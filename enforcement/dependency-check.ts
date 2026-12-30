import { LOCKABLE } from './lockdown-evidence.ts';
import { matchDependency } from './matcher.ts';
import type { Ecosystem, ExcludedOrg, PolicyMatch } from './types.ts';

/**
 * What one catalog tool needs in order to run, as recorded by
 * `npm run deps:refresh` in data/catalog-dependencies.json. Keeping a record
 * lets this check run offline and give the same answer every time.
 */
export interface DependencyRecord {
  package: string;
  version?: string;
  /** The day this record was read (YYYY-MM-DD). Each record has its own. */
  checked?: string;
  /**
   * all     every package it pulls in, however deep
   * direct  only the packages it names itself
   * partial only the top folder of a project made of several parts
   * none    could not be read; `why` says so
   */
  depth: 'all' | 'direct' | 'partial' | 'none';
  /** The registry's ecosystem, where it differs from the catalog entry's. */
  ecosystem?: Ecosystem;
  why?: string;
  /** Required packages only. Optional extras the builder must choose are left out. */
  requires: string[];
}

export interface CatalogTool {
  slug: string;
  ecosystem: Ecosystem;
}

export interface DependencyHit extends PolicyMatch {
  slug: string;
  requires: string;
}

/** A tool we read, ran and watched with its lockdown recipe in place (data/tool-tests.json). */
export interface ToolTest {
  package: string;
  /** The exact version that was tested. */
  version: string;
  tested: string;
  /** The written results. */
  report: string;
  /** The folder with the records of the sealed runs (see lockdown-evidence.ts). */
  evidence: string;
}

export interface Lockdowns {
  /** Tools that a valid lockdown recipe targets, by page name. */
  recipes: ReadonlySet<string>;
  tests: Record<string, ToolTest>;
}

/**
 * The one exception to the dependency block. OpenAI's Python library calls whatever address it
 * is given, and its word counter `tiktoken` only fetches files from one address that can be blocked.
 * A tool may need them (LOCKABLE) when a valid recipe keeps it away from the excluded companies
 * AND that recipe was tested on this exact version. A new version is blocked until it is tested.
 */
export function testedLockdown(slug: string, record: DependencyRecord, ecosystem: Ecosystem, locks: Lockdowns): boolean {
  const test = Object.hasOwn(locks.tests, slug) ? locks.tests[slug] : undefined;
  return (
    ecosystem === 'py' && !!test && locks.recipes.has(slug) && (record.depth === 'all' || record.depth === 'direct') &&
    !!record.version && record.version === test.version && record.package === test.package
  );
}

export interface DependencyCheckResult {
  blocked: DependencyHit[];
  /** Tools let in by the exception above. */
  locked: string[];
  /** Tools with no record at all. These fail the run. */
  missing: string[];
  /** Tools whose dependencies could not be fully read. Counted, never called clean. */
  unchecked: string[];
  /** Tools whose record is too old to rely on, or has no date. */
  old: string[];
}

/** A new release can add a dependency, so a record stops counting after this many days. */
export const MAX_AGE_DAYS = 90;

export function isOld(checked: string | undefined, today: Date): boolean {
  const read = Date.parse(checked ?? '');
  return Number.isNaN(read) || today.getTime() - read > MAX_AGE_DAYS * 86_400_000;
}

export function checkDependencies(
  tools: CatalogTool[],
  records: Record<string, DependencyRecord>,
  orgs: ExcludedOrg[],
  today: Date = new Date(),
  locks: Lockdowns = { recipes: new Set(), tests: {} },
): DependencyCheckResult {
  const out: DependencyCheckResult = { blocked: [], locked: [], missing: [], unchecked: [], old: [] };

  for (const tool of tools) {
    const record = Object.hasOwn(records, tool.slug) ? records[tool.slug] : undefined;
    if (!record) {
      out.missing.push(tool.slug);
      continue;
    }
    if (isOld(record.checked, today)) out.old.push(tool.slug);
    const ecosystem = record.ecosystem ?? tool.ecosystem;
    const hits = record.requires.flatMap((name) =>
      matchDependency({ name, ecosystem, source_file: tool.slug }, orgs).map((m) => ({ ...m, slug: tool.slug, requires: name })),
    );
    if (hits.length > 0 && hits.every((h) => Object.hasOwn(LOCKABLE, h.requires)) && testedLockdown(tool.slug, record, ecosystem, locks)) out.locked.push(tool.slug);
    else if (hits.length > 0) out.blocked.push(...hits);
    else if (record.depth === 'none' || record.depth === 'partial') out.unchecked.push(tool.slug);
  }
  return out;
}
