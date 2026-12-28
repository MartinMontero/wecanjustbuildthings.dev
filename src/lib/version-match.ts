/**
 * version-match.ts — does the version we checked fall inside the one asked for?
 *
 * Handles the forms people paste from package.json and requirements.txt. Anything
 * it cannot read does not fit, so an odd spelling can never earn a clean answer.
 */
const NUMBER = /^\d+(\.\d+)*$/;
const strip = (v: string) => v.trim().replace(/^v(?=\d)/i, '');

function compare(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}

/** True when `have` starts with the first `n` numbers of `want`. */
const sameStart = (have: number[], want: number[], n: number) => want.slice(0, n).every((x, i) => (have[i] ?? 0) === x);

function one(part: string, checked: string): boolean {
  const m = /^(===?|~=|!=|>=|<=|[~^=<>])?(.+)$/.exec(part);
  if (!m) return false;
  const op = m[1] ?? '=';
  const text = strip(m[2]!);
  const exact = op === '=' || op === '==' || op === '===';
  if (exact && text === checked) return true;
  const wild = text.replace(/(\.[x*])+$/i, '');
  if (!NUMBER.test(wild) || !NUMBER.test(checked)) return false;
  const want = wild.split('.').map(Number);
  const have = checked.split('.').map(Number);
  const c = compare(have, want);
  switch (op) {
    case '>=': return c >= 0;
    case '<=': return c <= 0;
    case '>': return c > 0;
    case '<': return c < 0;
    case '!=': return c !== 0;
    case '~=': return c >= 0 && sameStart(have, want, Math.max(want.length - 1, 1));
    case '~': return c >= 0 && sameStart(have, want, Math.min(want.length, 2));
    case '^': {
      const lead = want.findIndex((x) => x > 0);
      return c >= 0 && sameStart(have, want, lead === -1 ? want.length : lead + 1);
    }
    default: // "1" and "1.x" mean any release that starts that way; "1.4.0" only itself
      return wild !== text || want.length < 3 ? sameStart(have, want, want.length) : c === 0;
  }
}

export function fits(spec: string | undefined, checked: string | undefined): boolean {
  const want = (spec ?? '').trim();
  if (want === '' || /^([*x]|latest)$/i.test(want)) return true;
  if (!checked) return false;
  const have = strip(checked);
  return want.split('||').some((range) => {
    const parts = range.replace(/([<>=~^!])\s+/g, '$1').split(/[\s,]+/).filter(Boolean);
    return parts.length > 0 && parts.every((p) => one(p, have));
  });
}
