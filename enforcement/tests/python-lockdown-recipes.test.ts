import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadExcludedOrgs, loadProviderSignals } from '../config.ts';
import { collectDocEntries } from '../frontmatter.ts';
import { hasSecuritySensitiveFlag } from '../../scripts/i18n-security-gate.mjs';
import { validateRecipe } from '../layer3-provider-strings/recipe-validator.ts';

/** The tools let into the catalog by the tested-lockdown exception (enforcement/dependency-check.ts). */
const tests = JSON.parse(readFileSync('data/tool-tests.json', 'utf8')) as Record<string, { package: string; version: string }>;
const recipes = collectDocEntries('src/content/docs/recipes').entries.filter((r) => Object.hasOwn(tests, String(r.frontmatter.target_entry_slug)));
const catalog = collectDocEntries('src/content/docs/catalog').entries;
const orgs = loadExcludedOrgs();
const signals = loadProviderSignals();
const pageText = (file: string) => readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
const PYTHON = ['python3', 'python'].find((p) => spawnSync(p, ['-c', 'raise SystemExit(0)']).status === 0);
const skip = PYTHON ? false : 'no Python here';

/** Every address must point back at this computer, and these are the switches that turn tracking off. */
const TRACKING: Record<string, string> = { 'browser-use': 'ANONYMIZED_TELEMETRY', haystack: 'HAYSTACK_TELEMETRY_ENABLED', mem0: 'MEM0_TELEMETRY' };
const EMPTIED: Record<string, string[]> = { 'browser-use': ['BROWSER_USE_API_KEY', 'XAI_API_KEY'], haystack: [], mem0: ['OPENAI_API_BASE', 'OPENROUTER_API_KEY', 'XAI_API_KEY'] };

test('Browser Use, Haystack and Mem0 each have a recipe', () => {
  assert.deepEqual(recipes.map((r) => r.frontmatter.target_entry_slug).sort(), ['browser-use', 'haystack', 'mem0']);
});

for (const recipe of recipes) {
  const slug = String(recipe.frontmatter.target_entry_slug);
  const page = pageText(recipe.file);
  const code = (name: string) => page.match(new RegExp('```python title="' + name + '"[^\\n]*\\n([\\s\\S]*?)```'))?.[1] ?? '';
  const steps = recipe.frontmatter.verification_steps as Array<{ blocked_hosts?: string[] }>;
  const blocked = steps.flatMap((s) => s.blocked_hosts ?? []);
  const pasted = [...page.matchAll(/^0\.0\.0\.0 (\S+)$/gm)].map((m) => m[1]!);

  test(`${slug}: the recipe passes the lockdown contract, names the tested version, and is rejected if it forgets a company`, () => {
    assert.deepEqual(validateRecipe(recipe, { catalog, orgs, signals }).errors, []);
    assert.ok(page.includes(`${recipe.frontmatter.target_entry} ${tests[slug]!.version} on Linux`), 'the page names the version we tested');
    for (const key of orgs.filter((o) => o.llm_provider).map((o) => o.key)) {
      const copy = structuredClone(recipe);
      const guard = (copy.frontmatter.excluded_providers_unreachable_when as Array<{ must_not_be_one_of: string[] }>)[0]!;
      guard.must_not_be_one_of = guard.must_not_be_one_of.filter((v) => v !== key);
      assert.match(validateRecipe(copy, { catalog, orgs, signals }).errors.join('\n'), new RegExp(`"${key}" must appear`), key);
    }
    for (const g of recipe.frontmatter.excluded_providers_unreachable_when as Array<{ must_not_be_one_of: string[] }>) {
      assert.deepEqual([...g.must_not_be_one_of].sort(), orgs.map((o) => o.key).sort(), 'every setting forbids every company');
    }
  });

  test(`${slug}: the page is flagged, so a change to it asks for two reviews`, () => {
    assert.ok(hasSecuritySensitiveFlag(readFileSync(recipe.file, 'utf8')));
  });

  test(`${slug}: every address to block is on the page and in the source scan`, () => {
    const known = signals.flatMap((s) => s.endpoints);
    for (const host of blocked) {
      assert.ok(pasted.includes(host), `${host} is in the lines to paste`);
      assert.ok(known.some((k) => k === host || k.startsWith(`${host}/`)), host);
    }
  });

  test(`${slug}: the program loads the lockdown before the tool`, () => {
    const imports = code('app.py').split('\n').filter((l) => /^(import|from) /.test(l));
    assert.match(imports[0] ?? '', /^(import lockdown|from lockdown import)\b/);
    assert.ok(imports.length > 1);
  });

  if (slug === 'browser-use') test('browser-use: every site and tracker we know of is switched off in the browser', { skip }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'lockdown-'));
    try {
      writeFileSync(join(dir, 'lockdown.py'), code('lockdown.py'));
      const r = spawnSync(PYTHON!, ['-B', '-c', 'import json, lockdown; print(json.dumps([lockdown.KEEP_OUT, lockdown.NOWHERE]))'], { cwd: dir, encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
      const [out, rule] = JSON.parse(r.stdout) as [string[], string];
      for (const name of out) for (const h of [name, `*.${name}`]) assert.ok(rule.includes(`MAP ${h} ~NOTFOUND`), h);
      const known = [...pasted, ...signals.flatMap((s) => [...(s.sites ?? []), ...s.endpoints.map((e) => e.split('/')[0]!)])];
      const missing = known.filter((h) => !h.endsWith('azure.com') && !out.some((d) => h === d || h.endsWith(`.${d}`)));
      assert.deepEqual(missing, []);
      assert.match(code('app.py'), /local\.chrome_args = lambda \*a, \*\*k: \[lockdown\.NOWHERE, /);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  // The file is run, not read, with settings left over from other work.
  test(`${slug}: the lockdown file overrides old settings and keeps the proxy exceptions`, { skip }, () => {
    const dir = mkdtempSync(join(tmpdir(), 'lockdown-'));
    try {
      writeFileSync(join(dir, 'lockdown.py'), code('lockdown.py'));
      for (const [label, before, kept] of [
        ['nothing set', {}, []],
        ['both empty', { NO_PROXY: '', no_proxy: '' }, []],
        ['a list already there', { NO_PROXY: 'intranet.example,10.0.0.0/8' }, ['intranet.example', '10.0.0.0/8']],
      ] as Array<[string, Record<string, string>, string[]]>) {
        const env: Record<string, string | undefined> = { ...process.env, PYTHONDONTWRITEBYTECODE: '1' };
        for (const k of Object.keys(env)) if (/^no_proxy$/i.test(k)) delete env[k];
        Object.assign(env, { OPENAI_API_KEY: 'sk-real', OPENAI_BASE_URL: 'https://api.openai.com/v1', [TRACKING[slug]!]: 'true' }, before);
        for (const k of EMPTIED[slug]!) env[k] = 'real';
        const r = spawnSync(PYTHON!, ['-c', 'import json, os, lockdown; print(json.dumps(dict(os.environ)))'], { cwd: dir, env: env as NodeJS.ProcessEnv, encoding: 'utf8' });
        assert.equal(r.status, 0, `${label}: ${r.stderr}`);
        const after = JSON.parse(r.stdout) as Record<string, string>;
        assert.match(after.OPENAI_BASE_URL!, /^http:\/\/localhost:/);
        assert.notEqual(after.OPENAI_API_KEY, 'sk-real');
        assert.equal(after[TRACKING[slug]!], 'false');
        for (const k of EMPTIED[slug]!) assert.equal(after[k] ?? '', '', k);
        const list = (after.NO_PROXY ?? '').split(',');
        for (const host of [...pasted, 'localhost']) assert.ok(list.some((d) => host === d || host.endsWith(`.${d}`)), `${label}: ${host}`);
        for (const k of kept) assert.ok(list.includes(k), `${label}: lost ${k}`);
        assert.ok(list.every((d) => d && d === d.trim()), `${label}: stray comma or space`);
      }
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
}
