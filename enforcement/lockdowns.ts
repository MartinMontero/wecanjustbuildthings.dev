import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { DependencyRecord, Lockdowns, ToolTest } from './dependency-check.ts';
import { testedLockdown } from './dependency-check.ts';
import type { DocEntry } from './frontmatter.ts';
import { validateRecipe } from './layer3-provider-strings/recipe-validator.ts';
import { evidenceProblems } from './lockdown-evidence.ts';
import type { Ecosystem, ExcludedOrg, ProviderSignals } from './types.ts';

/**
 * Which tools have a valid lockdown recipe AND sealed runs that prove it works, as published, on
 * the version listed. The dependency check and the site both ask here, so they cannot disagree.
 * `problems` says why a listed test does not count. Throws when the list itself cannot be read.
 */
export function readLockdowns(input: { recipes: DocEntry[]; toolTestsFile: string; catalog: DocEntry[]; orgs: ExcludedOrg[]; signals: ProviderSignals[]; root?: string }): Lockdowns & { problems: string[] } {
  const { catalog, orgs, signals } = input;
  const pages = new Map(
    input.recipes
      .filter((e) => e.frontmatter.entry_type === 'recipe' && validateRecipe(e, { catalog, orgs, signals }).status === 'pass')
      .map((e) => [String(e.frontmatter.target_entry_slug), e.file]),
  );
  const tests: Record<string, ToolTest> = {};
  const problems: string[] = [];
  for (const [slug, test] of Object.entries(JSON.parse(readFileSync(input.toolTestsFile, 'utf8')) as Record<string, ToolTest>)) {
    const page = pages.get(slug);
    const wrong = !page ? ['no valid lockdown recipe'] : evidenceProblems(slug, test, readFileSync(page, 'utf8'), orgs, input.root);
    if (!existsSync(resolve(input.root ?? '.', test.report))) wrong.push(`no written report at ${test.report}`);
    if (wrong.length === 0) tests[slug] = test;
    else problems.push(...wrong.map((w) => `${slug}: ${w}`));
  }
  return { recipes: new Set(pages.keys()), tests, problems };
}

/** The page of the recipe a tool is let in by, or null when it needs none. */
export function lockdownRecipeOf(record: DependencyRecord | undefined, ecosystem: Ecosystem, locks: Lockdowns): string | null {
  if (!record) return null;
  const slug = Object.keys(locks.tests).find((s) => testedLockdown(s, record, record.ecosystem ?? ecosystem, locks));
  return slug ? `/recipes/${slug}-provider-lockdown/` : null;
}
