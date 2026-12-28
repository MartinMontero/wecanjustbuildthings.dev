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

export interface DependencyCheckResult {
  blocked: DependencyHit[];
  /** Matches that are waiting for a person to decide (data/dependency-review.json). */
  review: DependencyHit[];
  /** Tools with no record at all. These fail the run. */
  missing: string[];
  /** Tools whose dependencies could not be fully read. Counted, never called clean. */
  unchecked: string[];
  /** Review entries that match nothing any more, so the list cannot go stale unseen. */
  staleReview: string[];
}

export function checkDependencies(
  tools: CatalogTool[],
  records: Record<string, DependencyRecord>,
  reviewSlugs: string[],
  orgs: ExcludedOrg[],
): DependencyCheckResult {
  const out: DependencyCheckResult = { blocked: [], review: [], missing: [], unchecked: [], staleReview: [] };
  const waiting = new Set(reviewSlugs);
  const matched = new Set<string>();

  for (const tool of tools) {
    const record = Object.hasOwn(records, tool.slug) ? records[tool.slug] : undefined;
    if (!record) {
      out.missing.push(tool.slug);
      continue;
    }
    const ecosystem = record.ecosystem ?? tool.ecosystem;
    const hits = record.requires.flatMap((name) =>
      matchDependency({ name, ecosystem, source_file: tool.slug }, orgs).map((m) => ({ ...m, slug: tool.slug, requires: name })),
    );
    if (hits.length > 0) {
      matched.add(tool.slug);
      (waiting.has(tool.slug) ? out.review : out.blocked).push(...hits);
    } else if (record.depth === 'none' || record.depth === 'partial') {
      out.unchecked.push(tool.slug);
    }
  }
  out.staleReview = reviewSlugs.filter((s) => !matched.has(s));
  return out;
}
