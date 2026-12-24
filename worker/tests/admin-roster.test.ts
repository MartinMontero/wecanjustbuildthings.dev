/**
 * Two-tier role model contract (P2B): file-rooted superadmins + runtime-managed
 * roster admins. Same harness discipline as the other admin tests — plain
 * in-memory fakes + node:test, the REAL AdminCoordinator behind a hand-fake
 * namespace, and the compile-time deps seam for non-empty file fixtures.
 * Principals sign in with Bluesky and elevate (the only admin credential is the
 * resulting cookie session). Every INVARIANT of the P2B block is pinned here
 * by name:
 *   I1 — runtime can NEVER grant or revoke superadmin; file principals cannot
 *        be added to or removed from the roster (4xx, and no audit row).
 *   I2 — fails closed: empty file ⇒ every admin route rejects, management
 *        included; DB absent/unreachable ⇒ roster treated as EMPTY (superadmins
 *        work, roster admins don't) — management surfaces an explicit 5xx.
 *   I3 — every authenticated request (cookie path INCLUDED) re-derives the role
 *        from the current effective set; removal is effective next request.
 *   I4 — no self-registration; admin_audit is insert-only (no UPDATE/DELETE in
 *        code — pinned statically below).
 *   I5 — allowlist parsing/validation reused verbatim: ONE normalizer/validator
 *        (allowlist.ts), Cf-stripping included.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { routeAdmin } from '../admin/router.ts';
import { AdminCoordinator } from '../admin/coordinator.ts';
import { normalizeSubject, isValidSubject, type AdminAllowlist } from '../admin/allowlist.ts';
import { resolveAdminRole } from '../admin/roles.ts';
import { removeRosterEntry, listRosterEntries } from '../admin/roster.ts';
import { ADMIN_SESSION_COOKIE, purgeAdminSessions, putAdminSession, newAdminSessionId } from '../admin/session.ts';
import { SESSION_COOKIE, createSession } from '../auth/session.ts';
import { getOrCreateUserByIdentity } from '../auth/db.ts';
import type {
  KVNamespace, D1Database, D1PreparedStatement, D1Result,
  DurableObjectNamespace, DurableObjectState, RateLimit,
} from '../auth/cf.ts';
import type { AdminEnv } from '../admin/types.ts';

const ORIGIN = 'https://wecanjustbuildthings.dev';

// ---- fakes (same shapes as admin-auth.test.ts, plus roster/audit SQL) ----

function fakeKV(): KVNamespace {
  const store = new Map<string, string>();
  return {
    async get(k) { return store.has(k) ? store.get(k)! : null; },
    async put(k, v) { store.set(k, v); },
    async delete(k) { store.delete(k); },
    async list(options) {
      const prefix = options?.prefix ?? '';
      return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true };
    },
  };
}

interface RosterRow { provider: string; subject: string; added_by: string; added_at: number; note: string | null }
interface AuditRow {
  id: string; at: number; actor: string; action: string;
  provider: string; subject: string; method: string; note: string | null;
}

/** In-memory D1 covering BOTH the identity model (for Bluesky elevation) and
 *  the roster/audit tables of migrations/0002. `audit` is exposed so tests can
 *  assert exact rows. */
function fakeD1(): D1Database & { audit: AuditRow[]; roster: Map<string, RosterRow> } {
  const users = new Map<string, { id: string; created_at: number; display_name: string | null }>();
  const identities = new Map<string, { user_id: string }>(); // key: provider|subject
  const roster = new Map<string, RosterRow>();               // key: provider|subject
  const audit: AuditRow[] = [];
  const apply = (sql: string, a: unknown[]) => {
    if (sql.includes('DELETE FROM users')) { users.delete(a[0] as string); return; }
    if (sql.includes('INTO users')) {
      const id = a[0] as string;
      if (sql.includes('OR IGNORE') && users.has(id)) return;
      users.set(id, { id, created_at: a[1] as number, display_name: (a[2] ?? null) as string | null });
      return;
    }
    if (sql.includes('INTO identities')) {
      const key = `${a[0]}|${a[1]}`;
      if (sql.includes('OR IGNORE') && identities.has(key)) return;
      identities.set(key, { user_id: a[2] as string });
      return;
    }
    if (sql.includes('INTO admin_roster')) {
      const key = `${a[0]}|${a[1]}`;
      if (roster.has(key)) throw new Error('UNIQUE constraint failed: admin_roster');
      roster.set(key, {
        provider: a[0] as string, subject: a[1] as string,
        added_by: a[2] as string, added_at: a[3] as number, note: (a[4] ?? null) as string | null,
      });
      return;
    }
    if (sql.includes('DELETE FROM admin_roster')) { roster.delete(`${a[0]}|${a[1]}`); return; }
    if (sql.includes('INTO admin_audit')) {
      audit.push({
        id: a[0] as string, at: a[1] as number, actor: a[2] as string, action: a[3] as string,
        provider: a[4] as string, subject: a[5] as string, method: a[6] as string, note: (a[7] ?? null) as string | null,
      });
    }
  };
  const make = (sql: string): D1PreparedStatement => {
    let args: unknown[] = [];
    const stmt: D1PreparedStatement = {
      bind(...a) { args = a; return stmt; },
      async first<T>() {
        if (sql.includes('FROM admin_roster WHERE provider')) {
          return ((roster.get(`${args[0]}|${args[1]}`) ?? null) as T | null);
        }
        if (sql.includes('SELECT subject FROM identities')) {
          for (const [key, v] of identities) {
            const [provider, ...rest] = key.split('|');
            if (v.user_id === args[0] && provider === args[1]) return ({ subject: rest.join('|') } as T);
          }
          return null;
        }
        if (sql.includes('JOIN users')) {
          const idn = identities.get(`${args[0]}|${args[1]}`);
          return (((idn && users.get(idn.user_id)) ?? null) as T | null);
        }
        if (sql.includes('FROM users WHERE id')) return ((users.get(args[0] as string) ?? null) as T | null);
        if (sql.includes('FROM identities WHERE provider')) { const r = identities.get(`${args[0]}|${args[1]}`); return ((r ?? null) as T | null); }
        return null;
      },
      async run(): Promise<D1Result> { apply(sql, args); return { results: [], success: true }; },
      async all<T>(): Promise<D1Result<T>> {
        if (sql.includes('FROM admin_roster')) {
          const results = [...roster.values()].sort((x, y) => x.added_at - y.added_at) as T[];
          return { results, success: true };
        }
        return { results: [], success: true };
      },
    };
    return stmt;
  };
  return { prepare: make, async batch(stmts) { for (const s of stmts) await s.run(); return []; }, audit, roster };
}

/** Every call fails — the "D1 unreachable" fixture. */
function throwingD1(): D1Database {
  const stmt: D1PreparedStatement = {
    bind() { return stmt; },
    async first() { throw new Error('D1 unreachable'); },
    async run(): Promise<D1Result> { throw new Error('D1 unreachable'); },
    async all(): Promise<D1Result<never>> { throw new Error('D1 unreachable'); },
  };
  return { prepare: () => stmt, async batch() { throw new Error('D1 unreachable'); } };
}

function fakeCoordNamespace(): DurableObjectNamespace {
  const instances = new Map<string, AdminCoordinator>();
  const instanceFor = (name: string) => {
    let inst = instances.get(name);
    if (!inst) {
      const map = new Map<string, unknown>();
      const state: DurableObjectState = {
        storage: {
          async get<T>(key: string) { return map.get(key) as T | undefined; },
          async put<T>(key: string, value: T) { map.set(key, value); },
          async delete(key: string) { return map.delete(key); },
        },
        async blockConcurrencyWhile<T>(fn: () => Promise<T>) { return fn(); },
      };
      inst = new AdminCoordinator(state, {});
      instances.set(name, inst);
    }
    return inst;
  };
  return {
    idFromName: (name: string) => ({ toString: () => name }),
    get: (id) => ({ fetch: (request: Request) => instanceFor(id.toString()).fetch(request) }),
  };
}

const allowAllLimiter: RateLimit = { async limit() { return { success: true }; } };
const denyAllLimiter: RateLimit = { async limit() { return { success: false }; } };

type Env = AdminEnv & { ADMIN_SESSIONS: KVNamespace; DB: ReturnType<typeof fakeD1> };
function fakeEnv(overrides: Partial<AdminEnv> = {}): Env {
  return {
    ADMIN_SESSIONS: fakeKV(),
    ADMIN_COORD: fakeCoordNamespace(),
    SESSIONS: fakeKV(),
    DB: fakeD1(),
    SITE_URL: ORIGIN,
    AUTH_RATE_LIMITER: allowAllLimiter,
    ...overrides,
  } as Env;
}

const req = (path: string, init?: RequestInit) => new Request(`${ORIGIN}${path}`, init);
const EMPTY: AdminAllowlist = { bluesky: [] };

const cookieOf = (res: Response) => res.headers.get('set-cookie') ?? '';
const sessionIdOf = (res: Response) => /__Host-wcjbt_admin=([0-9a-f]{64})/.exec(cookieOf(res))?.[1] ?? '';
const withAdminCookie = (path: string, id: string, init?: RequestInit) =>
  req(path, { ...init, headers: { ...(init?.headers as Record<string, string> ?? {}), cookie: `${ADMIN_SESSION_COOKIE}=${id}` } });

/** Sign in with Bluesky (an ordinary user session for `did`), then elevate it. */
async function elevate(env: AdminEnv, did: string, deps: Parameters<typeof routeAdmin>[2]) {
  const user = await getOrCreateUserByIdentity(env.DB!, 'bluesky', did, null);
  const sid = await createSession({ SESSIONS: env.SESSIONS!, DB: env.DB! }, user, { provider: 'bluesky', subject: did });
  return routeAdmin(req('/api/admin/elevate/bluesky', {
    method: 'POST', headers: { cookie: `${SESSION_COOKIE}=${sid}` },
  }), env, deps);
}

/** A logged-in principal ready to call cookie-authenticated routes. */
interface Session { id: string; csrf: string; did: string }
async function loginAs(env: AdminEnv, did: string, deps: Parameters<typeof routeAdmin>[2]): Promise<Session> {
  const res = await elevate(env, did, deps);
  assert.equal(res.status, 200);
  const { csrf } = (await res.json()) as { csrf: string };
  return { id: sessionIdOf(res), csrf, did };
}

/** Cookie-path mutation call (same-site, CSRF header riding along). */
const mutate = (path: string, s: Session, body: unknown, env: AdminEnv, deps: Parameters<typeof routeAdmin>[2]) =>
  routeAdmin(withAdminCookie(path, s.id, {
    method: 'POST', body: JSON.stringify(body), headers: { 'x-admin-csrf': s.csrf },
  }), env, deps);

const SUPER = 'did:plc:filesuper1';
const SUPER_WEB = 'did:web:owner.example';
const FILE_ADMIN = 'did:plc:fileadmin1';
let seq = 0;
/** A fresh, never-before-seen DID for a roster target. */
const freshDid = () => `did:plc:roster${(seq++).toString().padStart(4, '0')}`;

/** File fixture: two superadmins + one file-resident 'admin' (Ruling 1). */
function fileFixture(): { allowlist: AdminAllowlist } {
  return {
    allowlist: {
      bluesky: [
        { did: SUPER, role: 'superadmin' },
        { did: SUPER_WEB, role: 'superadmin' },
        { did: FILE_ADMIN, role: 'admin' },
      ],
    },
  };
}

// ---- I5: the ONE shared normalizer/validator ----

test('I5 normalizeSubject strips ALL Cf format chars (U+202A bidi included), Unicode-trims, keeps DIDs exact', () => {
  const did = 'did:plc:MiXeD123';
  assert.equal(normalizeSubject('bluesky', `\u202A${did}\u202C`), did); // bidi override wrap
  assert.equal(normalizeSubject('bluesky', `\u200B ${did}\u2060 `), did); // zero-width + word joiner
  assert.equal(normalizeSubject('bluesky', ` ${did}\u3000`), did); // Unicode whitespace trim
  assert.equal(normalizeSubject('bluesky', ' \u202Adid:plc:MiXeD\u202C '), 'did:plc:MiXeD'); // case preserved after strip
});

test('I5 isValidSubject enforces the SAME rule as the file matcher (did:plc|web only)', () => {
  assert.equal(isValidSubject('bluesky', 'did:plc:ok123'), true);
  assert.equal(isValidSubject('bluesky', 'did:web:owner.example'), true);
  assert.equal(isValidSubject('bluesky', 'did:key:z6Mk'), false);
  assert.equal(isValidSubject('bluesky', 'alice.bsky.social'), false); // handles are mutable pointers, never subjects
  assert.equal(isValidSubject('bluesky', ''), false);
  assert.equal(isValidSubject('github' as never, 'did:plc:ok123'), false); // unrecognised provider is never valid
});

// ---- I1: runtime can NEVER grant or revoke superadmin ----

test('I1 file principals cannot be ADDED to the roster (409) and nothing lands in the audit', async () => {
  const env = fakeEnv();
  const deps = fileFixture();
  const s = await loginAs(env, SUPER, deps);
  for (const subject of [SUPER, SUPER_WEB, FILE_ADMIN]) {
    const res = await mutate('/api/admin/admins/add', s, { provider: 'bluesky', subject }, env, deps);
    assert.equal(res.status, 409, 'file-resident add must conflict');
  }
  assert.equal(env.DB.audit.length, 0, 'refused mutations must not be audited as roster changes');
  assert.equal(env.DB.roster.size, 0);
});

test('I1 file principals cannot be REMOVED at runtime (403, no audit) — superadmin and file admin alike', async () => {
  const env = fakeEnv();
  const deps = fileFixture();
  const s = await loginAs(env, SUPER, deps);
  for (const subject of [SUPER, SUPER_WEB, FILE_ADMIN]) {
    const res = await mutate('/api/admin/admins/remove', s, { provider: 'bluesky', subject }, env, deps);
    assert.equal(res.status, 403, `${subject} file principal must be immutable`);
  }
  assert.equal(env.DB.audit.length, 0);
});

test('I1 the roster can only ever yield role admin — a roster add never grants superadmin', async () => {
  const env = fakeEnv();
  const deps = fileFixture();
  const s = await loginAs(env, SUPER, deps);
  const newDid = freshDid();
  assert.equal((await mutate('/api/admin/admins/add', s, { provider: 'bluesky', subject: newDid }, env, deps)).status, 200);
  assert.equal(await resolveAdminRole('bluesky', newDid, env, deps), 'admin');
  // …and the file always wins: the file superadmin resolves from the file even
  // with a roster present.
  assert.equal(await resolveAdminRole('bluesky', SUPER, env, deps), 'superadmin');
});

test('I1 (Ruling 1) a FILE admin holds no roster-mutation rights: management routes reject it like any non-superadmin', async () => {
  const env = fakeEnv();
  const deps = fileFixture();
  const s = await loginAs(env, FILE_ADMIN, deps); // file admin CAN log in…
  assert.equal((await routeAdmin(withAdminCookie('/api/admin/whoami', s.id), env, deps)).status, 200);
  // …but sees the same generic 401 on every management route (no role oracle).
  const list = await routeAdmin(withAdminCookie('/api/admin/admins', s.id), env, deps);
  assert.equal(list.status, 401);
  assert.deepEqual(await list.json(), { error: 'authentication failed' });
  assert.equal((await mutate('/api/admin/admins/add', s, { provider: 'bluesky', subject: freshDid() }, env, deps)).status, 401);
  assert.equal((await mutate('/api/admin/admins/remove', s, { provider: 'bluesky', subject: freshDid() }, env, deps)).status, 401);
});

// ---- I2: fails closed ----

test('I2 EMPTY file ⇒ management endpoints reject even a valid Bluesky session: no superadmin, no roster mutations, ever', async () => {
  const env = fakeEnv();
  const deps = { allowlist: EMPTY };
  // Elevation is impossible (allowlist reject)…
  assert.equal((await elevate(env, SUPER, deps)).status, 401);
  // …and management with no admin cookie is rejected, whatever header rides along.
  assert.equal((await routeAdmin(req('/api/admin/admins'), env, deps)).status, 401);
  const add = await routeAdmin(req('/api/admin/admins/add', {
    method: 'POST', body: JSON.stringify({ provider: 'bluesky', subject: freshDid() }),
    headers: { authorization: `Bearer ${SUPER}` },
  }), env, deps);
  assert.equal(add.status, 401);
  assert.equal(env.DB.roster.size, 0);
});

test('I2 DB binding ABSENT: file superadmin keeps working; roster admin is denied; management is an explicit 503', async () => {
  const deps = fileFixture();
  const rosterDid = freshDid();
  // Seed a roster admin while the DB is up, and keep their live session.
  const envUp = fakeEnv();
  const superSession = await loginAs(envUp, SUPER, deps);
  assert.equal((await mutate('/api/admin/admins/add', superSession, { provider: 'bluesky', subject: rosterDid }, envUp, deps)).status, 200);
  const rosterSession = await loginAs(envUp, rosterDid, deps);

  // Same stores, DB gone.
  const envDown = { ...envUp, DB: undefined } as AdminEnv;
  assert.equal((await routeAdmin(withAdminCookie('/api/admin/whoami', superSession.id), envDown, deps)).status, 200, 'file superadmin unaffected');
  assert.equal((await routeAdmin(withAdminCookie('/api/admin/whoami', rosterSession.id), envDown, deps)).status, 401, 'roster admin fails closed');
  const reElevate = await routeAdmin(req('/api/admin/elevate/bluesky', { method: 'POST' }), envDown, deps);
  assert.equal(reElevate.status, 503, 'elevation needs the identity DB — fails closed');
  assert.equal((await routeAdmin(withAdminCookie('/api/admin/admins', superSession.id), envDown, deps)).status, 503, 'management surfaces missing DB');
});

test('I2 DB UNREACHABLE (throws): roster treated as empty on auth; management list is an explicit 503, never file-only', async () => {
  const deps = fileFixture();
  const rosterDid = freshDid();
  const envUp = fakeEnv();
  const superSession = await loginAs(envUp, SUPER, deps);
  assert.equal((await mutate('/api/admin/admins/add', superSession, { provider: 'bluesky', subject: rosterDid }, envUp, deps)).status, 200);
  const rosterSession = await loginAs(envUp, rosterDid, deps);

  const envDown = { ...envUp, DB: throwingD1() } as AdminEnv;
  assert.equal((await routeAdmin(withAdminCookie('/api/admin/whoami', superSession.id), envDown, deps)).status, 200);
  assert.equal((await routeAdmin(withAdminCookie('/api/admin/whoami', rosterSession.id), envDown, deps)).status, 401);
  const list = await routeAdmin(withAdminCookie('/api/admin/admins', superSession.id), envDown, deps);
  assert.equal(list.status, 503, 'a file-only list must never be served as complete');
  assert.deepEqual(await list.json(), { error: 'roster unavailable' });
  // Mutations against an unreachable roster are 5xx too — never silently dropped.
  const add = await mutate('/api/admin/admins/add', superSession, { provider: 'bluesky', subject: freshDid() }, envDown, deps);
  assert.equal(add.status, 503);
});

// ---- I3: per-request re-derivation, cookie path included ----

test('I3 a roster admin can log in and use whoami; REMOVAL (data layer, no purge) kills the live cookie session on its next request', async () => {
  const env = fakeEnv();
  const deps = fileFixture();
  const superSession = await loginAs(env, SUPER, deps);
  const rosterDid = freshDid();
  assert.equal((await mutate('/api/admin/admins/add', superSession, { provider: 'bluesky', subject: rosterDid }, env, deps)).status, 200);

  const rosterSession = await loginAs(env, rosterDid, deps);
  assert.equal((await routeAdmin(withAdminCookie('/api/admin/whoami', rosterSession.id), env, deps)).status, 200);

  // Remove straight at the data layer — deliberately bypassing the route and its
  // best-effort purge — so what this proves is the PER-REQUEST role re-check.
  await removeRosterEntry(env.DB, { provider: 'bluesky', subject: rosterDid, actor: 'test', method: 'cookie', now: Date.now() });
  assert.equal((await routeAdmin(withAdminCookie('/api/admin/whoami', rosterSession.id), env, deps)).status, 401);
  // …and the session was destroyed, not merely rejected.
  assert.equal(await env.ADMIN_SESSIONS.get(`adm:${rosterSession.id}`), null);
});

test('I3 removal via the ROUTE additionally purges the removed admin\'s live sessions from KV (best-effort hygiene)', async () => {
  const env = fakeEnv();
  const deps = fileFixture();
  const superSession = await loginAs(env, SUPER, deps);
  const rosterDid = freshDid();
  assert.equal((await mutate('/api/admin/admins/add', superSession, { provider: 'bluesky', subject: rosterDid }, env, deps)).status, 200);
  const rosterSession = await loginAs(env, rosterDid, deps);
  assert.ok(await env.ADMIN_SESSIONS.get(`adm:${rosterSession.id}`), 'live before removal');

  assert.equal((await mutate('/api/admin/admins/remove', superSession, { provider: 'bluesky', subject: rosterDid }, env, deps)).status, 200);
  // The record is gone from KV immediately — no next-request round-trip needed…
  assert.equal(await env.ADMIN_SESSIONS.get(`adm:${rosterSession.id}`), null);
  // …and the superadmin's own session survived the purge untouched.
  assert.equal((await routeAdmin(withAdminCookie('/api/admin/whoami', superSession.id), env, deps)).status, 200);
});

test('I3 purge is BEST-EFFORT: a KV that cannot list() never fails the removal (the guard stays authoritative)', async () => {
  const kv = fakeKV();
  const id = newAdminSessionId();
  await putAdminSession(kv, id, 'did:plc:purgeme', 'bluesky');
  const broken: KVNamespace = { ...kv, async list() { throw new Error('KV list unavailable'); } };
  await purgeAdminSessions(broken, 'bluesky', 'did:plc:purgeme'); // must not throw
  assert.ok(await kv.get(`adm:${id}`), 'record intact — next-request re-check owns revocation');
  // …and a working purge only deletes the matching principal.
  const other = newAdminSessionId();
  await putAdminSession(kv, other, 'did:plc:keepme', 'bluesky');
  await purgeAdminSessions(kv, 'bluesky', 'did:plc:purgeme');
  assert.equal(await kv.get(`adm:${id}`), null);
  assert.ok(await kv.get(`adm:${other}`));
});

test('I3 LOGOUT destroy-on-null: a de-listed principal\'s logout destroys the record and 401s — never leaves it alive', async () => {
  const env = fakeEnv();
  const deps = fileFixture();
  const superSession = await loginAs(env, SUPER, deps);
  const rosterDid = freshDid();
  assert.equal((await mutate('/api/admin/admins/add', superSession, { provider: 'bluesky', subject: rosterDid }, env, deps)).status, 200);
  const rosterSession = await loginAs(env, rosterDid, deps);
  await removeRosterEntry(env.DB, { provider: 'bluesky', subject: rosterDid, actor: 'test', method: 'cookie', now: Date.now() });

  // No CSRF header at all: membership fails first, the record must still die.
  const out = await routeAdmin(withAdminCookie('/api/admin/logout', rosterSession.id, { method: 'POST' }), env, deps);
  assert.equal(out.status, 401);
  assert.equal(await env.ADMIN_SESSIONS.get(`adm:${rosterSession.id}`), null, 'destroyed, not merely rejected');
});

// ---- role rides the auth responses (drives console panel routing) ----

test('elevation + whoami report role: file superadmin ⇒ superadmin, roster member ⇒ admin', async () => {
  const env = fakeEnv();
  const deps = fileFixture();

  const login = await elevate(env, SUPER, deps);
  assert.equal(((await login.clone().json()) as { role: string }).role, 'superadmin');
  const superId = sessionIdOf(login);
  const who = await routeAdmin(withAdminCookie('/api/admin/whoami', superId), env, deps);
  assert.equal(((await who.json()) as { role: string }).role, 'superadmin');

  // Seed a roster admin and confirm THEIR responses carry role admin, not superadmin.
  const { csrf } = (await login.json()) as { csrf: string };
  const rosterDid = freshDid();
  await mutate('/api/admin/admins/add', { id: superId, csrf, did: SUPER }, { provider: 'bluesky', subject: rosterDid }, env, deps);
  const rosterLogin = await elevate(env, rosterDid, deps);
  assert.equal(((await rosterLogin.json()) as { role: string }).role, 'admin');
});

// ---- management API surface ----

test('list returns file principals marked immutable ∪ roster entries with provenance', async () => {
  const env = fakeEnv();
  const deps = fileFixture();
  const s = await loginAs(env, SUPER, deps);
  const rosterDid = freshDid();
  assert.equal((await mutate('/api/admin/admins/add', s, { provider: 'bluesky', subject: rosterDid, note: 'Ops teammate' }, env, deps)).status, 200);

  const res = await routeAdmin(withAdminCookie('/api/admin/admins', s.id), env, deps);
  assert.equal(res.status, 200);
  const { admins } = (await res.json()) as { admins: Record<string, unknown>[] };
  const file = admins.filter((a) => a.source === 'file');
  const roster = admins.filter((a) => a.source === 'roster');
  assert.equal(file.length, 3); // two superadmins + one file admin
  assert.ok(file.every((a) => a.immutable === true && a.provider === 'bluesky'));
  assert.equal(file.filter((a) => a.role === 'superadmin').length, 2);
  assert.equal(file.filter((a) => a.role === 'admin').length, 1); // Ruling 1: recorded role honored
  assert.equal(roster.length, 1);
  assert.deepEqual(
    { provider: roster[0].provider, subject: roster[0].subject, role: roster[0].role, note: roster[0].note, added_by: roster[0].added_by },
    { provider: 'bluesky', subject: rosterDid, role: 'admin', note: 'Ops teammate', added_by: `bluesky:${SUPER}` },
  );
  assert.equal(typeof roster[0].added_at, 'number');
});

test('audit rows are EXACT: add + remove, actor provider:subject, method cookie', async () => {
  const env = fakeEnv();
  const deps = fileFixture();
  const s = await loginAs(env, SUPER, deps);
  const target = freshDid();
  assert.equal((await mutate('/api/admin/admins/add', s, { provider: 'bluesky', subject: target, note: 'Temp' }, env, deps)).status, 200);
  assert.equal((await mutate('/api/admin/admins/remove', s, { provider: 'bluesky', subject: target }, env, deps)).status, 200);

  assert.equal(env.DB.audit.length, 2);
  const [add, remove] = env.DB.audit;
  assert.deepEqual(
    { action: add.action, actor: add.actor, provider: add.provider, subject: add.subject, method: add.method, note: add.note },
    { action: 'admin.add', actor: `bluesky:${SUPER}`, provider: 'bluesky', subject: target, method: 'cookie', note: 'Temp' },
  );
  assert.deepEqual(
    { action: remove.action, actor: remove.actor, provider: remove.provider, subject: remove.subject, method: remove.method, note: remove.note },
    { action: 'admin.remove', actor: `bluesky:${SUPER}`, provider: 'bluesky', subject: target, method: 'cookie', note: null },
  );
  assert.ok(add.id && remove.id && add.id !== remove.id);
  assert.equal(typeof add.at, 'number');
});

test('duplicate add → 409; remove of a non-member → 404 (Ruling 4)', async () => {
  const env = fakeEnv();
  const deps = fileFixture();
  const s = await loginAs(env, SUPER, deps);
  const target = freshDid();
  assert.equal((await mutate('/api/admin/admins/add', s, { provider: 'bluesky', subject: target }, env, deps)).status, 200);
  assert.equal((await mutate('/api/admin/admins/add', s, { provider: 'bluesky', subject: target }, env, deps)).status, 409);
  assert.equal((await mutate('/api/admin/admins/remove', s, { provider: 'bluesky', subject: freshDid() }, env, deps)).status, 404);
  assert.equal(env.DB.audit.length, 1, 'only the successful add is audited');
});

test('pasted DID input is normalized through the shared normalizer and the success response echoes the clean DID', async () => {
  const env = fakeEnv();
  const deps = fileFixture();
  const s = await loginAs(env, SUPER, deps);
  const target = freshDid();
  const res = await mutate('/api/admin/admins/add', s, { provider: 'bluesky', subject: ` \u202A${target}\u202C ` }, env, deps);
  assert.equal(res.status, 200);
  const body = (await res.json()) as { subject: string };
  assert.equal(body.subject, target); // invisibles stripped
  assert.ok(env.DB.roster.has(`bluesky|${target}`), 'stored clean');
});

test('validation errors surface only AFTER superadmin auth (no pre-auth format oracle); garbage is 400 post-auth', async () => {
  const env = fakeEnv();
  const deps = fileFixture();
  // Unauthenticated malformed body: generic 401, never a validation message.
  const anon = await routeAdmin(req('/api/admin/admins/add', { method: 'POST', body: 'not json{' }), env, deps);
  assert.equal(anon.status, 401);
  assert.deepEqual(await anon.json(), { error: 'authentication failed' });
  // Authenticated superadmin: malformed body / bad provider / bad subject → 400.
  const s = await loginAs(env, SUPER, deps);
  assert.equal((await routeAdmin(withAdminCookie('/api/admin/admins/add', s.id, {
    method: 'POST', body: 'not json{', headers: { 'x-admin-csrf': s.csrf },
  }), env, deps)).status, 400);
  assert.equal((await mutate('/api/admin/admins/add', s, { provider: 'github', subject: 'x' }, env, deps)).status, 400);
  assert.equal((await mutate('/api/admin/admins/add', s, { subject: freshDid() }, env, deps)).status, 400); // provider required
  assert.equal((await mutate('/api/admin/admins/add', s, { provider: 'bluesky', subject: 'not-a-did' }, env, deps)).status, 400);
  assert.equal((await mutate('/api/admin/admins/add', s, { provider: 'bluesky', subject: 'did:key:z6Mk' }, env, deps)).status, 400);
  assert.equal((await mutate('/api/admin/admins/add', s, { provider: 'bluesky', subject: 'alice.bsky.social' }, env, deps)).status, 400);
  assert.equal(env.DB.roster.size, 0);
});

test('cookie mutations demand the coordinator CSRF token and a same-site request', async () => {
  const env = fakeEnv();
  const deps = fileFixture();
  const s = await loginAs(env, SUPER, deps);
  const body = JSON.stringify({ provider: 'bluesky', subject: freshDid() });
  // cross-site → 403 before anything else
  assert.equal((await routeAdmin(withAdminCookie('/api/admin/admins/add', s.id, {
    method: 'POST', body, headers: { 'sec-fetch-site': 'cross-site', 'x-admin-csrf': s.csrf },
  }), env, deps)).status, 403);
  // missing / wrong token → 403, nothing written
  assert.equal((await routeAdmin(withAdminCookie('/api/admin/admins/add', s.id, { method: 'POST', body }), env, deps)).status, 403);
  assert.equal((await routeAdmin(withAdminCookie('/api/admin/admins/add', s.id, {
    method: 'POST', body, headers: { 'x-admin-csrf': 'f'.repeat(64) },
  }), env, deps)).status, 403);
  assert.equal(env.DB.roster.size, 0);
});

test('management authenticates by cookie session only: an Authorization header is never a credential', async () => {
  const env = fakeEnv();
  const deps = fileFixture();
  const body = JSON.stringify({ provider: 'bluesky', subject: freshDid() });
  for (const authorization of [`Bearer ${SUPER}`, SUPER, `Basic ${btoa(`${SUPER}:x`)}`]) {
    const add = await routeAdmin(req('/api/admin/admins/add', { method: 'POST', body, headers: { authorization } }), env, deps);
    assert.equal(add.status, 401);
    assert.deepEqual(await add.json(), { error: 'authentication failed' });
    assert.equal((await routeAdmin(req('/api/admin/admins', { headers: { authorization } }), env, deps)).status, 401);
    assert.equal((await routeAdmin(req('/api/admin/admins/remove', { method: 'POST', body, headers: { authorization } }), env, deps)).status, 401);
  }
  assert.equal(env.DB.roster.size, 0);
  assert.equal(env.DB.audit.length, 0);
});

test('a Bluesky file superadmin manages via cookie+CSRF (elevate path); roster Bluesky admins resolve via elevate too', async () => {
  const env = fakeEnv();
  const deps = fileFixture();
  const elevated = await elevate(env, SUPER, deps);
  assert.equal(elevated.status, 200);
  const { csrf } = (await elevated.json()) as { csrf: string };
  const adminId = sessionIdOf(elevated);
  const res = await routeAdmin(withAdminCookie('/api/admin/admins/add', adminId, {
    method: 'POST', body: JSON.stringify({ provider: 'bluesky', subject: 'did:plc:teammate9' }),
    headers: { 'x-admin-csrf': csrf },
  }), env, deps);
  assert.equal(res.status, 200);
  assert.equal(env.DB.audit[0].actor, `bluesky:${SUPER}`);
  // The roster DID elevates like any admin: proven user session + roster membership.
  const tElevated = await elevate(env, 'did:plc:teammate9', deps);
  assert.equal(tElevated.status, 200);
  // …and, as a plain admin, is refused management (same generic 401).
  assert.equal((await routeAdmin(withAdminCookie('/api/admin/admins', sessionIdOf(tElevated)), env, deps)).status, 401);
});

test('rows with an unrecognised provider never resolve or surface in the roster', async () => {
  const env = fakeEnv();
  const deps = fileFixture();
  const strayDid = 'did:plc:strayroster';
  // A roster row stored under a provider value the code does not recognise.
  env.DB.roster.set(`other|${strayDid}`, { provider: 'other', subject: strayDid, added_by: 'x', added_at: 1, note: null });
  // It never authorizes: role resolution binds the provider…
  assert.equal(await resolveAdminRole('bluesky', strayDid, env, deps), null);
  assert.equal(await resolveAdminRole('other' as never, strayDid, env, deps), null);
  assert.equal((await elevate(env, strayDid, deps)).status, 401);
  // …and it is never listed as a manageable admin.
  assert.deepEqual(await listRosterEntries(env.DB), []);
  const s = await loginAs(env, SUPER, deps);
  const { admins } = (await (await routeAdmin(withAdminCookie('/api/admin/admins', s.id), env, deps)).json()) as { admins: Array<{ subject: string }> };
  assert.ok(!admins.some((a) => a.subject === strayDid));
  // A mutation naming that provider is refused as an invalid principal, never written.
  assert.equal((await mutate('/api/admin/admins/remove', s, { provider: 'other', subject: strayDid }, env, deps)).status, 400);
  assert.equal(env.DB.audit.length, 0);
});

test('admin-manage bucket: all three management routes 429 when the limiter trips', async () => {
  const env = fakeEnv({ AUTH_RATE_LIMITER: denyAllLimiter });
  for (const [path, method] of [
    ['/api/admin/admins', 'GET'], ['/api/admin/admins/add', 'POST'], ['/api/admin/admins/remove', 'POST'],
  ] as const) {
    assert.equal((await routeAdmin(req(path, { method }), env)).status, 429, `${method} ${path}`);
  }
});

test('deny-by-default holds around the new surface: wrong verbs and near-miss paths are 404', async () => {
  const env = fakeEnv();
  assert.equal((await routeAdmin(req('/api/admin/admins', { method: 'POST' }), env)).status, 404);
  assert.equal((await routeAdmin(req('/api/admin/admins', { method: 'DELETE' }), env)).status, 404);
  assert.equal((await routeAdmin(req('/api/admin/admins/add', { method: 'GET' }), env)).status, 404);
  assert.equal((await routeAdmin(req('/api/admin/admins/remove', { method: 'GET' }), env)).status, 404);
  assert.equal((await routeAdmin(req('/api/admin/admins/anything'), env)).status, 404);
});

// ---- I4: insert-only audit, pinned statically ----

test('I4 admin_audit is INSERT-only in code: no UPDATE or DELETE against it exists anywhere in the worker', () => {
  for (const rel of ['../admin/roster.ts', '../admin/router.ts', '../admin/roles.ts', '../admin/session.ts']) {
    const source = readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8');
    assert.doesNotMatch(source, /UPDATE\s+admin_audit/i, `${rel} must never UPDATE admin_audit`);
    assert.doesNotMatch(source, /DELETE\s+FROM\s+admin_audit/i, `${rel} must never DELETE from admin_audit`);
  }
  const roster = readFileSync(fileURLToPath(new URL('../admin/roster.ts', import.meta.url)), 'utf8');
  assert.match(roster, /INSERT INTO admin_audit/, 'the audit is written by INSERT alone');
});
