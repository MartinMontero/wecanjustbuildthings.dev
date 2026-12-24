import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authJson, authError } from '../auth/respond.ts';
import {
  newSessionId, sessionCookie, clearSessionCookie, readCookie,
  createSession, destroySession, resolveSession, SESSION_COOKIE, type AuthEnv,
} from '../auth/session.ts';
import { getOrCreateUserByIdentity, getUserById, getIdentitySubject } from '../auth/db.ts';
import { sanitizeDisplayName } from '../auth/display-name.ts';
import worker from '../index.ts';
import type { KVNamespace, D1Database, D1PreparedStatement, D1Result } from '../auth/cf.ts';

// ---- in-memory fakes (only what the code calls) ----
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

interface UserRow { id: string; created_at: number; display_name: string | null }
function fakeD1(): D1Database {
  const users = new Map<string, UserRow>();
  const identities = new Map<string, { user_id: string }>(); // key: provider|subject
  const apply = (sql: string, a: unknown[]) => {
    if (sql.includes('DELETE FROM users')) { users.delete(a[0] as string); return; }
    if (sql.includes('INTO users')) {
      const id = a[0] as string;
      if (sql.includes('OR IGNORE') && users.has(id)) return; // OR IGNORE: keep existing
      users.set(id, { id, created_at: a[1] as number, display_name: (a[2] ?? null) as string | null });
      return;
    }
    if (sql.includes('INTO identities')) {
      const key = `${a[0]}|${a[1]}`;
      if (sql.includes('OR IGNORE') && identities.has(key)) return; // OR IGNORE: don't clobber a racer
      identities.set(key, { user_id: a[2] as string }); // INSERT / OR REPLACE: (re)point
    }
  };
  const make = (sql: string): D1PreparedStatement => {
    let args: unknown[] = [];
    const stmt: D1PreparedStatement = {
      bind(...a) { args = a; return stmt; },
      async first<T>() {
        if (sql.includes('SELECT subject FROM identities')) { // reverse read: (user_id, provider) → subject
          for (const [key, v] of identities) {
            const [provider, ...rest] = key.split('|');
            if (v.user_id === args[0] && provider === args[1]) return ({ subject: rest.join('|') } as T);
          }
          return null;
        }
        if (sql.includes('JOIN users')) { // joined returning-user read
          const idn = identities.get(`${args[0]}|${args[1]}`);
          return (((idn && users.get(idn.user_id)) ?? null) as T | null);
        }
        if (sql.includes('FROM users WHERE id')) return ((users.get(args[0] as string) ?? null) as T | null);
        if (sql.includes('FROM identities WHERE provider')) { const r = identities.get(`${args[0]}|${args[1]}`); return ((r ?? null) as T | null); }
        return null;
      },
      async run(): Promise<D1Result> { apply(sql, args); return { results: [], success: true }; },
      async all<T>(): Promise<D1Result<T>> { return { results: [], success: true }; },
    };
    return stmt;
  };
  return { prepare: make, async batch(stmts) { for (const s of stmts) await s.run(); return []; } };
}

const envOf = (): AuthEnv => ({ SESSIONS: fakeKV(), DB: fakeD1() });
const withCookie = (id: string) => new Request('https://wecanjustbuildthings.dev/api/auth/session', { headers: { cookie: `${SESSION_COOKIE}=${id}` } });

test('authJson sets NO access-control-allow-origin and hardening headers', () => {
  const res = authJson({ ok: true });
  assert.equal(res.headers.get('access-control-allow-origin'), null); // never readable cross-origin
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('referrer-policy'), 'no-referrer');
});

test('authError is a generic 401 that does not leak which check failed', () => {
  const res = authError();
  assert.equal(res.status, 401);
});

test('newSessionId is a unique 256-bit (64 hex) CSPRNG token', () => {
  const a = newSessionId(), b = newSessionId();
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.notEqual(a, b);
});

test('sessionCookie is a __Host- HttpOnly/Secure/Lax cookie; clear expires it', () => {
  const c = sessionCookie('abc', 100);
  assert.ok(c.startsWith('__Host-wcjbt_session=abc'));
  for (const attr of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/', 'Max-Age=100']) assert.ok(c.includes(attr), `missing ${attr}`);
  assert.ok(!/Domain=/i.test(c)); // __Host- forbids Domain
  assert.ok(clearSessionCookie().includes('Max-Age=0'));
});

test('readCookie extracts the named cookie value', () => {
  const req = new Request('https://x/', { headers: { cookie: 'a=1; __Host-wcjbt_session=tok; b=2' } });
  assert.equal(readCookie(req, SESSION_COOKIE), 'tok');
  assert.equal(readCookie(req, 'missing'), undefined);
});

test('createSession → resolveSession round-trips to the live user', async () => {
  const env = envOf();
  const user = await getOrCreateUserByIdentity(env.DB, 'bluesky', 'did:plc:alice', 'Alice');
  const id = await createSession(env, user, { provider: 'bluesky', subject: 'did:plc:alice' });
  const resolved = await resolveSession(withCookie(id), env);
  assert.ok(resolved);
  assert.equal(resolved!.user.id, user.id);
  assert.equal(resolved!.user.displayName, 'Alice');
});

test('resolveSession returns null for no cookie, unknown id, and dangling user', async () => {
  const env = envOf();
  assert.equal(await resolveSession(new Request('https://x/'), env), null); // no cookie
  assert.equal(await resolveSession(withCookie('deadbeef'), env), null);    // unknown session
  // session pointing at a user that doesn't exist in D1
  await env.SESSIONS.put('sess:orphan', JSON.stringify({ userId: 'ghost', createdAt: Date.now() }));
  assert.equal(await resolveSession(withCookie('orphan'), env), null);
});

test('resolveSession rejects a tampered/corrupt session record (malformed JSON or no userId)', async () => {
  const env = envOf();
  await env.SESSIONS.put('sess:garbage', 'not json{');                        // unparseable
  assert.equal(await resolveSession(withCookie('garbage'), env), null);
  await env.SESSIONS.put('sess:nouser', JSON.stringify({ createdAt: 1 }));    // valid JSON, no userId
  assert.equal(await resolveSession(withCookie('nouser'), env), null);
});

test('destroySession invalidates the session', async () => {
  const env = envOf();
  const user = await getOrCreateUserByIdentity(env.DB, 'bluesky', 'did:plc:bob', null);
  const id = await createSession(env, user, { provider: 'bluesky', subject: 'did:plc:bob' });
  assert.ok(await resolveSession(withCookie(id), env));
  await destroySession(env, id);
  assert.equal(await resolveSession(withCookie(id), env), null);
});

test('getOrCreateUserByIdentity is idempotent per (provider, subject) and isolates identities', async () => {
  const env = envOf();
  const first = await getOrCreateUserByIdentity(env.DB, 'bluesky', 'did:plc:same', 'Name');
  const again = await getOrCreateUserByIdentity(env.DB, 'bluesky', 'did:plc:same', 'Ignored');
  assert.equal(again.id, first.id); // same identity → same user, no duplicate
  const other = await getOrCreateUserByIdentity(env.DB, 'bluesky', 'did:plc:xyz', null);
  assert.notEqual(other.id, first.id); // different identity → different user (v1: no auto-link)
  assert.equal((await getUserById(env.DB, first.id))!.id, first.id);
});

test('getOrCreateUserByIdentity repairs a dangling identity (user row vanished) without returning a phantom id', async () => {
  const env = envOf();
  const first = await getOrCreateUserByIdentity(env.DB, 'bluesky', 'did:plc:dangle', 'Orig');
  // Simulate the user row disappearing out from under the identity.
  await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(first.id).run();
  assert.equal(await getUserById(env.DB, first.id), null);
  const repaired = await getOrCreateUserByIdentity(env.DB, 'bluesky', 'did:plc:dangle', 'New');
  assert.notEqual(repaired.id, first.id);           // repointed to a fresh user
  assert.ok(await getUserById(env.DB, repaired.id)); // and that user actually exists (no phantom)
});

test('resolveSession serves the denormalized user snapshot without a live D1 read', async () => {
  const env = envOf();
  const user = await getOrCreateUserByIdentity(env.DB, 'bluesky', 'did:plc:denorm', 'Denorma');
  const id = await createSession(env, user, { provider: 'bluesky', subject: 'did:plc:denorm' });
  // Delete the user from D1: if resolveSession still returns it, it used the session
  // snapshot (the perf fast path), not a per-page-load D1 lookup.
  await env.DB.prepare('DELETE FROM users WHERE id = ?').bind(user.id).run();
  const resolved = await resolveSession(withCookie(id), env);
  assert.ok(resolved);
  assert.equal(resolved!.user.id, user.id);
  assert.equal(resolved!.user.displayName, 'Denorma');
});

test('rows with an unrecognised provider never resolve to a user', async () => {
  const env = envOf();
  // A stored identity row under a provider value the code does not recognise.
  const strayUser = 'stray-user';
  await env.DB.batch([
    env.DB.prepare('INSERT INTO users (id, created_at, display_name) VALUES (?, ?, ?)').bind(strayUser, 1, 'Stray'),
    env.DB.prepare('INSERT INTO identities (provider, subject, user_id, created_at) VALUES (?, ?, ?, ?)').bind('other', 'did:plc:shared', strayUser, 1),
  ]);
  // A Bluesky sign-in for the same subject string gets its OWN user — never the stray row's.
  const user = await getOrCreateUserByIdentity(env.DB, 'bluesky', 'did:plc:shared', 'Real');
  assert.notEqual(user.id, strayUser);
  // And the stray user has no recognised identity subject to elevate.
  assert.equal(await getIdentitySubject(env.DB, strayUser, 'bluesky'), null);
});

test('sanitizeDisplayName drops control chars, trims, caps length, and nulls empties', () => {
  assert.equal(sanitizeDisplayName('  Alice  '), 'Alice');
  assert.equal(sanitizeDisplayName('Bad\tName '), 'BadName'); // tab + trailing space removed
  assert.equal(sanitizeDisplayName('Inner Space'), 'Inner Space'); // legit inner spaces preserved
  assert.equal(sanitizeDisplayName('x'.repeat(200))!.length, 64);
  assert.equal(sanitizeDisplayName('   '), null);
  assert.equal(sanitizeDisplayName(null), null);
  assert.equal(sanitizeDisplayName(undefined), null);
});

test('sanitizeDisplayName preserves non-Latin names (es/ar/emoji), stripping only control chars', () => {
  // The audience is trilingual: Arabic, accented Latin, and emoji must survive intact…
  assert.equal(sanitizeDisplayName('Café Niño'), 'Café Niño');
  assert.equal(sanitizeDisplayName('أبو محمد'), 'أبو محمد');
  assert.equal(sanitizeDisplayName('Ada 😀'), 'Ada 😀');
  // …while an interior C0 control char (here a bell, U+0007) is still removed.
  assert.equal(sanitizeDisplayName('Aha\u0007 Lee'), 'Aha Lee');
});

// ---- only a session minted by a Bluesky sign-in authenticates ----

/** A session record in the shape written before sessions carried their proving
 *  provider and subject — the record every pre-binding sign-in left in KV. */
async function putLegacySession(env: AuthEnv, id: string, userId: string) {
  await env.SESSIONS.put(`sess:${id}`, JSON.stringify({ userId, createdAt: 1, userCreatedAt: 1, displayName: 'Legacy' }));
}

test('a legacy session for a user with no Bluesky identity never authenticates, at the store or the endpoint', async () => {
  const env = envOf();
  // The user's only identity is under another provider; the session predates binding.
  await env.DB.batch([
    env.DB.prepare('INSERT INTO users (id, created_at, display_name) VALUES (?, ?, ?)').bind('legacy-user', 1, 'Legacy'),
    env.DB.prepare('INSERT INTO identities (provider, subject, user_id, created_at) VALUES (?, ?, ?, ?)').bind('other', 'legacy-subject', 'legacy-user', 1),
  ]);
  await putLegacySession(env, 'legacy', 'legacy-user');
  assert.equal(await resolveSession(withCookie('legacy'), env), null);
  // Through the Worker: GET /api/auth/session reports signed out.
  const res = await worker.fetch(withCookie('legacy'), { SESSIONS: env.SESSIONS, DB: env.DB } as never);
  assert.deepEqual(await res.json(), { authenticated: false });
});

test('a legacy session is rejected even when the same user also holds a Bluesky identity', async () => {
  const env = envOf();
  const user = await getOrCreateUserByIdentity(env.DB, 'bluesky', 'did:plc:hasboth', 'Both');
  await putLegacySession(env, 'legacy-both', user.id);
  // Holding a Bluesky identity is not enough: the CURRENT session must come from Bluesky.
  assert.equal(await resolveSession(withCookie('legacy-both'), env), null);
  const fresh = await createSession(env, user, { provider: 'bluesky', subject: 'did:plc:hasboth' });
  const resolved = await resolveSession(withCookie(fresh), env);
  assert.ok(resolved);
  assert.deepEqual(resolved!.origin, { provider: 'bluesky', subject: 'did:plc:hasboth' });
});

test('a session record naming any other provider, or with no subject, never resolves', async () => {
  const env = envOf();
  const user = await getOrCreateUserByIdentity(env.DB, 'bluesky', 'did:plc:shape', null);
  const base = { userId: user.id, createdAt: 1, userCreatedAt: 1, displayName: null };
  await env.SESSIONS.put('sess:otherprov', JSON.stringify({ ...base, provider: 'other', subject: 'did:plc:shape' }));
  await env.SESSIONS.put('sess:nosubject', JSON.stringify({ ...base, provider: 'bluesky' }));
  await env.SESSIONS.put('sess:emptysubject', JSON.stringify({ ...base, provider: 'bluesky', subject: '' }));
  for (const id of ['otherprov', 'nosubject', 'emptysubject']) {
    assert.equal(await resolveSession(withCookie(id), env), null, id);
  }
});
