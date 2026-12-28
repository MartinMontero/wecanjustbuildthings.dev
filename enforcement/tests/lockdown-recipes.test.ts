import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadExcludedOrgs, loadProviderSignals } from '../config.ts';
import { collectDocEntries } from '../frontmatter.ts';
import { validateRecipe } from '../layer3-provider-strings/recipe-validator.ts';

const ctx = {
  catalog: collectDocEntries('src/content/docs/catalog').entries,
  orgs: loadExcludedOrgs(),
  signals: loadProviderSignals(),
};
const recipes = collectDocEntries('src/content/docs/recipes').entries.filter((e) => e.file.includes('-lockdown'));

test('Goose and Ollama each have a recipe', () => {
  assert.deepEqual(recipes.map((r) => r.frontmatter.target_entry_slug).sort(), ['goose', 'ollama']);
});

for (const recipe of recipes) {
  const name = String(recipe.frontmatter.target_entry);
  test(`${name}: the recipe passes the lockdown contract`, () => {
    assert.ok(recipe, 'recipe exists');
    assert.deepEqual(validateRecipe(recipe, ctx).errors, []);
  });

  test(`${name}: a recipe that forgets any of the three companies is rejected`, () => {
    assert.ok(recipe);
    for (const key of ['openai', 'xai', 'meta']) {
      const copy = structuredClone(recipe);
      for (const g of copy.frontmatter.excluded_providers_unreachable_when as Array<{ must_not_be_one_of: string[] }>) {
        g.must_not_be_one_of = g.must_not_be_one_of.filter((v) => v !== key);
      }
      assert.match(validateRecipe(copy, ctx).errors.join('\n'), new RegExp(`"${key}" must appear`), key);
    }
  });

  test(`${name}: each setting must forbid all three on its own, not only between them`, () => {
    assert.ok(recipe);
    const count = (recipe.frontmatter.excluded_providers_unreachable_when as unknown[]).length;
    assert.ok(count > 1);
    for (let i = 0; i < count; i += 1) {
      const copy = structuredClone(recipe);
      const guard = (copy.frontmatter.excluded_providers_unreachable_when as Array<{ must_not_be_one_of: string[] }>)[i]!;
      guard.must_not_be_one_of = guard.must_not_be_one_of.filter((v) => v !== 'openai');
      assert.match(validateRecipe(copy, ctx).errors.join('\n'), /"openai" must appear/, `setting ${i + 1}`);
    }
  });

  test(`${name}: every address the recipe tells people to block is on the page and in the source scan`, () => {
    assert.ok(recipe);
    const steps = recipe.frontmatter.verification_steps as Array<{ blocked_hosts?: string[] }>;
    const known = ctx.signals.flatMap((s) => s.endpoints);
    for (const host of steps.flatMap((s) => s.blocked_hosts ?? [])) {
      assert.ok(readFileSync(recipe.file, 'utf8').includes(`0.0.0.0 ${host}\n`), `${host} is in the lines to paste`);
      assert.ok(known.some((k) => k === host || k.startsWith(`${host}/`)), host);
    }
  });
}

test('the Ollama recipe turns the cloud off and rules out the launchers for banned tools', () => {
  const guards = recipes.find((r) => r.frontmatter.target_entry_slug === 'ollama')!.frontmatter.excluded_providers_unreachable_when as Array<{ setting_path: string; must_be_one_of: string[]; must_not_be_one_of: string[] }>;
  assert.deepEqual(guards.find((g) => g.setting_path === 'disable_ollama_cloud')!.must_be_one_of, ['true']);
  // Every name Ollama gives its launchers for OpenAI's and Meta's own tools, at 6f1fe30.
  const launch = guards.find((g) => g.setting_path === 'ollama launch')!.must_not_be_one_of;
  for (const tool of ['codex', 'chatgpt', 'codex-app', 'codex-desktop', 'codex-gui', 'muse', 'muse-code']) assert.ok(launch.includes(tool), tool);
});
