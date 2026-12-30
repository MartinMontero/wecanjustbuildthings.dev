import { readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { loadExcludedOrgs, loadProviderSignals } from '../../enforcement/config.ts';
import type { DependencyRecord } from '../../enforcement/dependency-check.ts';
import { collectDocEntries, type DocEntry } from '../../enforcement/frontmatter.ts';
import { lockdownRecipeOf, readLockdowns } from '../../enforcement/lockdowns.ts';
import type { Ecosystem, ExcludedOrg } from '../../enforcement/types.ts';

export interface SiteLockdowns {
  catalog: DocEntry[];
  orgs: ExcludedOrg[];
  /** What was read about each package, by catalog page name, and by "ecosystem:name" for the rest. */
  saved: { tools: Record<string, DependencyRecord>; packages: Record<string, DependencyRecord> };
  recipeOf(record: DependencyRecord | undefined, ecosystem: Ecosystem): string | null;
}

/** At build time: the catalog, what each tool needs, and which tools are let in only by a tested recipe. */
export function siteLockdowns(root = process.cwd()): SiteLockdowns {
  const docs = join(root, 'src/content/docs');
  const catalog = collectDocEntries(join(docs, 'catalog')).entries;
  const orgs = loadExcludedOrgs(join(root, 'enforcement/excluded-organizations.yaml'));
  const locks = readLockdowns({
    recipes: collectDocEntries(join(docs, 'recipes')).entries,
    toolTestsFile: join(root, 'data/tool-tests.json'),
    catalog, orgs, root,
    signals: loadProviderSignals(join(root, 'enforcement/excluded-provider-signals.yaml')),
  });
  const saved = JSON.parse(readFileSync(join(root, 'data/catalog-dependencies.json'), 'utf8')) as SiteLockdowns['saved'];
  return { catalog, orgs, saved, recipeOf: (record, ecosystem) => lockdownRecipeOf(record, ecosystem, locks) };
}

export const slugOf = (file: string): string => basename(file).replace(/\.mdx?$/, '');
