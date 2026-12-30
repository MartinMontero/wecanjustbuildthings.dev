/**
 * studio-stack.ts — eligibility + reproducibility rules for Build Studio's
 * GENERATED stacks (issues #3 and #4).
 *
 * The catalog displays far more than the Studio should ever recommend: datasets,
 * `under_review` entries, `blocked` entries, and permissively-licensed-but-
 * flagged (`origin_advisory`) entries. Showing them in the catalog is fine;
 * silently folding them into a starter the Studio calls "verified, policy-clean"
 * is not. These pure helpers encode the rule once so the blueprint, the add-tool
 * search, and the Catalog "Build with this" seed all agree — and so it is testable.
 */

export interface StackCandidate {
  kind?: string;
  verification?: string;
  advisory?: string | null;
  /** How much of what it needs was read (see enforcement/dependency-check.ts). */
  deps?: string | null;
  /** Set on a tool that is listed only with a lockdown recipe. */
  providerAgnostic?: boolean;
  /** The recipe a tool may only be used with, because it needs a blocked company's code. */
  lockdownRecipe?: string | null;
}

/**
 * #4 — eligibility for a generated stack. No catalog entry is owned by an excluded
 * company or known to need one's code (it could not publish otherwise). For some, what
 * they need could not be read: those stay available but are labelled (dependencyNote)
 * and never picked for the builder. `verified` is the *additional* human-review bar.
 * Generated stacks therefore admit both `verified` and `under_review` entries —
 * the Studio labels which is which (★) rather than silently presenting all as
 * fully vetted — but never `blocked` (failed) entries or datasets. A tool that is safe
 * only with its lockdown recipe stays out too: a generated project cannot carry the recipe's
 * steps, such as the hosts file, so the Studio points to the recipe instead.
 */
export function eligibleForStack(it: StackCandidate): boolean {
  return it.kind !== 'dataset' && it.verification !== 'blocked' && !it.lockdownRecipe;
}

/**
 * Whether an eligible tool may be the DEFAULT auto-pick. Advisory entries
 * (Meta/OpenAI/xAI-origin, permissively licensed) are eligible and selectable as
 * an explicit, warning-labelled alternative, but must never be auto-selected — so
 * e.g. `react` is never the default app framework over Svelte. The same goes for a
 * tool the builder has to lock down before using it.
 */
export function autoPickable(it: StackCandidate): boolean {
  return !it.advisory && !it.providerAgnostic && it.deps !== 'none' && it.deps !== 'partial';
}

/** What to say about a tool whose dependencies were not read all the way down. */
export function dependencyNote(it: StackCandidate): string {
  if (it.deps === 'all') return '';
  if (it.deps === 'direct') return 'we read only the packages it names itself';
  return 'we have not been able to read what it needs; check it yourself';
}

/** Sort key: 0 for clean entries, 1 for advisory ones — orders advisory tools
 *  last among a capability's options. */
export function advisoryRank(it: StackCandidate): number {
  return it.advisory ? 1 : 0;
}

/**
 * #3 — pin a generated package.json's dependencies to the version whose own
 * dependencies were checked, or else the one on the catalog page, instead of the
 * unbounded `latest`. We emit an EXACT version (not a `^` range),
 * so a starter installs the same screened version rather than a compatible-but-
 * unscreened newer minor/patch. Entries with no recorded version fall back to
 * `latest`. A leading `v` (some ecosystems tag releases `v1.2.3`) is stripped so
 * the version is a valid npm specifier. NOTE: this pins the DIRECT dependencies;
 * a committed lockfile is still what freezes the full transitive tree.
 */
export function pinnedDependencies(
  jsDeps: { name: string; version?: string | null; checkedVersion?: string | null }[],
): Record<string, string> {
  return Object.fromEntries(
    jsDeps.map((it) => {
      const v = (it.checkedVersion ?? it.version)?.trim().replace(/^v/, '');
      return [it.name, v ? v : 'latest']; // exact pin, not a `^` range
    }),
  );
}

/** The license-at-commit facts a catalog entry carries (subset of the Studio's
 *  Item / the session receipt). */
export interface ReceiptFacts {
  license?: string | null;
  commit?: string | null;
  licenseUrl?: string | null;
  verification?: string;
}

/** A licence counts as verified at a commit only when a person finished the
 *  review. Some entries still under review already have a commit recorded. */
export function hasVerifiedReceipt(r: ReceiptFacts): boolean {
  return r.verification === 'verified' && Boolean(r.commit?.trim());
}

/**
 * Movement 2, "receipts travel" — the license-at-commit receipt rendered for the
 * DOWNLOADED artifacts (README.md, AGENT_PROMPT.txt), so the evidence shown in
 * the blueprint UI travels into the files the builder keeps, not just the screen.
 * Pure + total: an entry with no pinned commit yields an honest "verification
 * pending" note (or nothing), never a fabricated claim.
 *   - 'markdown' (README): links the claim to the recorded license source.
 *   - 'plain' (AGENT_PROMPT): the same facts without markup.
 */
export function receiptLine(r: ReceiptFacts, style: 'markdown' | 'plain'): string {
  const license = r.license?.trim();
  const sha = r.commit?.trim();
  if (!sha || !hasVerifiedReceipt(r)) return license ? ` — license ${license} (verification pending)` : '';
  const label = license
    ? `license ${license} verified at ${sha.slice(0, 7)}`
    : `license verified at ${sha.slice(0, 7)}`;
  if (style === 'markdown' && r.licenseUrl) return ` — [${label}](${r.licenseUrl})`;
  return ` — ${label}`;
}

/** Names as the Studio uses them, by catalog page address. The Studio tells tools
 *  apart by name, so where two entries share one, the later says which language it
 *  is for: "atproto" and "atproto (dart)". An npm name is never altered, because it
 *  goes into package.json. */
export function uniqueNames(items: { name: string; url: string; ecosystem?: string | null }[]): Map<string, string> {
  const owner = new Map<string, string>();
  for (const it of items) if (!owner.has(it.name) || it.ecosystem === 'js') owner.set(it.name, it.url);
  return new Map(items.map((it) => [it.url, owner.get(it.name) === it.url ? it.name : `${it.name} (${it.ecosystem ?? it.url})`]));
}

/** The tool a "Build with this" link means, as the name the Studio uses for it.
 *  `seed` is the tool's page address ("/catalog/atproto-dart/", in any language),
 *  or its name, as older links have. Null when the catalog has no such tool. */
export function resolveSeed(seed: string, items: { name: string; url: string; ecosystem?: string | null }[]): string | null {
  const names = uniqueNames(items);
  const page = /^(?:\/(?:es|ar))?(\/catalog\/[^/]+)\/?$/.exec(seed);
  if (page) return names.get(`${page[1]}/`) ?? null;
  return [...names.values()].find((n) => n === seed) ?? null;
}
