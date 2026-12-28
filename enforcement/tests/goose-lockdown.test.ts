import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadExcludedOrgs, loadProviderSignals } from '../config.ts';
import { collectDocEntries } from '../frontmatter.ts';
import { validateRecipe } from '../layer3-provider-strings/recipe-validator.ts';

const ctx = {
  catalog: collectDocEntries('src/content/docs/catalog').entries,
  orgs: loadExcludedOrgs(),
  signals: loadProviderSignals(),
};
const recipe = collectDocEntries('src/content/docs/recipes').entries.find((e) => e.file.includes('goose-provider-lockdown'));

test('the Goose recipe passes the lockdown contract', () => {
  assert.ok(recipe, 'recipe exists');
  assert.deepEqual(validateRecipe(recipe, ctx).errors, []);
});

test('a recipe that forgets any of the three companies is rejected', () => {
  assert.ok(recipe);
  for (const key of ['openai', 'xai', 'meta']) {
    const copy = structuredClone(recipe);
    for (const g of copy.frontmatter.excluded_providers_unreachable_when as Array<{ must_not_be_one_of: string[] }>) {
      g.must_not_be_one_of = g.must_not_be_one_of.filter((v) => v !== key);
    }
    assert.match(validateRecipe(copy, ctx).errors.join('\n'), new RegExp(`"${key}" must appear`), key);
  }
});

test('every address the recipe tells people to block is on the page and in the source scan', () => {
  assert.ok(recipe);
  const steps = recipe.frontmatter.verification_steps as Array<{ blocked_hosts: string[] }>;
  const known = ctx.signals.flatMap((s) => s.endpoints);
  for (const host of steps.flatMap((s) => s.blocked_hosts)) {
    assert.ok(known.some((k) => k === host || k.startsWith(`${host}/`)), host);
  }
});
