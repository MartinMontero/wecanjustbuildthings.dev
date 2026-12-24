/**
 * Display-name hygiene shared by every sign-in path (worker/auth/bluesky.ts) and
 * the admin roster's operator notes (worker/admin/router.ts).
 */

/** A display name is user-facing only, never an identifier. Drop C0 control chars
 *  + DEL, trim, and cap length so it can't be abused as a smuggling channel. */
export function sanitizeDisplayName(input?: string | null): string | null {
  if (typeof input !== 'string') return null;
  let cleaned = '';
  for (const ch of input) {
    const code = ch.codePointAt(0) ?? 0;
    if (code >= 0x20 && code !== 0x7f) cleaned += ch;
  }
  cleaned = cleaned.trim().slice(0, 64);
  return cleaned.length ? cleaned : null;
}
