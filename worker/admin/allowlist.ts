/**
 * The committed FILE tier of the two-tier admin model — the single authority on
 * WHO may govern the admin set itself. Checked on every admin request, after
 * (never instead of) cryptographic verification of the identity.
 *
 * TWO TIERS (role resolution: worker/admin/roles.ts — file first, file wins):
 *   - THIS FILE: file-rooted principals, PR-governed (add/remove = commit +
 *     review + deploy) and IMMUTABLE AT RUNTIME — there is NO runtime write-path
 *     to this set, and the management API refuses file-resident subjects (add →
 *     409, remove → 403). An entry's `role` is honored as recorded: only
 *     'superadmin' entries may mutate the runtime roster below; a file entry
 *     recorded 'admin' is an admin with no roster-mutation rights. The file is a
 *     COMPLETE governance surface on its own — a fork may run its entire admin
 *     set through PRs with the roster empty forever.
 *   - RUNTIME ROSTER (D1 `admin_roster`, migrations/0002_admin_roster.sql):
 *     role 'admin' only — the roster can never yield superadmin. Mutable
 *     exclusively by file superadmins via /api/admin/admins, every mutation
 *     written to the insert-only `admin_audit`.
 *
 * FAILS CLOSED. There is no self-registration, no environment override, and no
 * dev/test bypass. An identity absent from file ∪ roster is rejected — including
 * an identity with a perfectly valid Bluesky sign-in — and removal (commit + deploy,
 * or a roster remove) revokes any live session on its next request (per-request
 * role re-derivation in worker/admin/router.ts). An absent or unreachable DB
 * treats the ROSTER as empty: file principals keep working, roster admins are
 * denied — never degraded-open.
 *
 * Downstream deployers (this is AGPL software — run your own instance):
 * constitute your own admin set by editing the `bluesky` array below in your fork.
 * Each entry is a full AT-Proto DID (did:plc:… / did:web:…), NOT a handle —
 * handles are mutable pointers someone else can later hold; DIDs are stable.
 * Find yours by signing in with Bluesky and resolving your handle (e.g.
 * com.atproto.identity.resolveHandle). Review additions like code (they are
 * code): one identity per line, a comment saying who it is, and review before
 * merge.
 */

export type AdminRole = 'superadmin' | 'admin';

export interface AdminBlueskyEntry {
  /** AT-Proto DID (did:plc:… / did:web:…). */
  readonly did: string;
  readonly role: AdminRole;
}

export interface AdminAllowlist {
  readonly bluesky: readonly AdminBlueskyEntry[];
}

/** The only admin provider: principals are AT-Proto DIDs. */
export type AdminProvider = 'bluesky';

/** The committed allowlist — the constituted admin set of THIS deployment
 *  (wecanjustbuildthings.dev). Every entry is owner-declared and multi-source
 *  verified before landing; changes enter only through reviewed commits. */
export const ADMIN_ALLOWLIST: AdminAllowlist = {
  bluesky: [
    // Martin Montero (site operator). Handle monteroxr.bsky.social — the DID (not the
    // mutable handle) is stored, taken from his completed AT-Proto OAuth session in
    // the production auth store and confirmed via live resolveHandle.
    { did: 'did:plc:nli4gouip2eswhsrzqbiatyz', role: 'superadmin' },
  ],
};

const DID = /^did:(plc|web):[a-zA-Z0-9._:%-]+$/;
const ROLES: readonly AdminRole[] = ['superadmin', 'admin'];

/** True only for a well-formed entry (malformed entries can never match — a typo
 *  in the allowlist must never accidentally grant access). */
export function isWellFormedBlueskyEntry(entry: AdminBlueskyEntry): boolean {
  return DID.test(entry.did) && ROLES.includes(entry.role);
}

/** True only for a well-formed DID present in the list (exact match — DIDs are
 *  identifiers, not user input to normalize). */
export function isAllowedBlueskyDid(list: AdminAllowlist, did: string): boolean {
  if (typeof did !== 'string' || !DID.test(did)) return false;
  return list.bluesky.some((entry) => isWellFormedBlueskyEntry(entry) && entry.did === did);
}

/** The role recorded for an allowlisted identity, or null if not a member. Today
 *  this is informational (whoami/audit); Phases 5–6 gate capabilities on it. */
export function adminRoleFor(
  list: AdminAllowlist,
  provider: AdminProvider,
  subject: string,
): AdminRole | null {
  if (provider !== 'bluesky') return null; // unrecognised provider never matches
  if (!isAllowedBlueskyDid(list, subject)) return null;
  return list.bluesky.find((e) => e.did === subject)?.role ?? null;
}

/** Strip ALL Unicode format characters (category Cf — bidi overrides like U+202A,
 *  zero-width joiners, word joiners… the invisibles a copy-paste smuggles around
 *  an identifier), then Unicode-trim; DIDs are exact after the strip. THE single
 *  normalizer for admin-principal input — the roster management API reuses it
 *  verbatim; never write a second implementation. */
export function normalizeSubject(_provider: AdminProvider, subject: string): string {
  return subject.replace(/\p{Cf}/gu, '').trim();
}

/** True only for a NORMALIZED subject (see normalizeSubject) that satisfies the
 *  same rule the file matcher above enforces — DID, one validator shared by the
 *  file tier and the roster management API, never two. An unrecognised provider
 *  is never valid. */
export function isValidSubject(provider: AdminProvider, subject: string): boolean {
  return provider === 'bluesky' && DID.test(subject);
}
