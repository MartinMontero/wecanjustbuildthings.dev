import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { loadExcludedOrgs, loadProviderSignals } from '../config.ts';
import { collectDocEntries } from '../frontmatter.ts';
import { hasSecuritySensitiveFlag } from '../../scripts/i18n-security-gate.mjs';
import { validateRecipe } from '../layer3-provider-strings/recipe-validator.ts';

const ctx = {
  catalog: collectDocEntries('src/content/docs/catalog').entries,
  orgs: loadExcludedOrgs(),
  signals: loadProviderSignals(),
};
const all = collectDocEntries('src/content/docs/recipes').entries.filter((e) => e.file.includes('-lockdown'));
// The three Python recipes are set up in a file, not in the terminal: see python-lockdown-recipes.test.ts.
const recipes = all.filter((r) => ['goose', 'ollama'].includes(String(r.frontmatter.target_entry_slug)));

// On Windows a bare `bash` can mean the Linux subsystem, so Git's own is named.
const GIT_BASH = 'C:/Program Files/Git/bin/bash.exe';
const BASH = process.platform === 'win32' && existsSync(GIT_BASH) ? GIT_BASH : 'bash';
const POWERSHELL = (process.platform === 'win32' ? ['powershell.exe', 'pwsh'] : ['pwsh']).find((p) => spawnSync(p, ['-NoProfile', '-Command', 'exit 0']).status === 0);

/** Windows checkouts can end lines with CRLF. */
const pageText = (raw: string) => raw.replaceAll('\r\n', '\n');

test('every lockdown recipe is known here, so none goes untested', () => {
  assert.deepEqual(all.map((r) => r.frontmatter.target_entry_slug).sort(), ['browser-use', 'goose', 'haystack', 'mem0', 'ollama']);
});

for (const recipe of recipes) {
  const name = String(recipe.frontmatter.target_entry);
  test(`${name}: the recipe passes the lockdown contract`, () => {
    assert.ok(recipe, 'recipe exists');
    assert.deepEqual(validateRecipe(recipe, ctx).errors, []);
  });

  test(`${name}: the page is flagged, so a change to it asks for two reviews`, () => {
    assert.ok(hasSecuritySensitiveFlag(readFileSync(recipe.file, 'utf8')));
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
    const page = pageText(readFileSync(recipe.file, 'utf8'));
    for (const host of steps.flatMap((s) => s.blocked_hosts ?? [])) {
      assert.ok(page.includes(`0.0.0.0 ${host}\n`), `${host} is in the lines to paste`);
      assert.ok(known.some((k) => k === host || k.startsWith(`${host}/`)), host);
    }
  });

  const proxyBlocks = () => [...pageText(readFileSync(recipe.file, 'utf8')).matchAll(/^( *)```(sh|powershell|ini)[^\n]*\n([\s\S]*?)^ *```/gm)]
    .map((m) => ({ lang: m[2]!, code: m[3]!.replaceAll(new RegExp(`^${m[1]}`, 'gm'), '') }))
    .filter((b) => /no_proxy/i.test(b.code));
  const hosts = (recipe.frontmatter.verification_steps as Array<{ blocked_hosts?: string[] }>).flatMap((s) => s.blocked_hosts ?? []);
  /** Go and Rust programs both take "openai.com" to mean that name and everything under it. */
  const covers = (value: string, why: string) => {
    const list = value.split(',');
    for (const host of hosts) assert.ok(list.some((d) => host === d || host.endsWith(`.${d}`)), `${why}: ${host} is not covered by ${value}`);
    assert.ok(list.every((d) => d && d === d.trim()), `${why}: stray comma or space in ${value}`);
  };

  // The commands are run, not read. Programs differ on which spelling they look at first, and Go is
  // changing its order, so both must hold the names.
  test(`${name}: the macOS and Linux proxy commands keep what was there and set both spellings`, () => {
    const blocks = proxyBlocks().filter((b) => b.lang === 'sh');
    assert.equal(blocks.length, 2, 'one for the terminal and one for Mac apps');
    for (const { code } of blocks) for (const [label, setup, kept] of [
      ['nothing set', '', []],
      ['both empty', "NO_PROXY=''; no_proxy='';", []],
      ['upper case only', "NO_PROXY='localhost,10.0.0.0/8';", ['localhost', '10.0.0.0/8']],
      ['lower case only', "no_proxy='localhost,.corp.example';", ['localhost', '.corp.example']],
      ['upper case empty', "NO_PROXY=''; no_proxy='localhost';", ['localhost']],
    ] as const) {
      // A stand-in for the Mac's launchctl, holding the same two values.
      const mac = 'launchctl() { case "$1" in getenv) eval "printf %s \\"\\$$2\\"";; setenv) eval "$2=\\$3"; export "$2";; esac; };';
      const r = spawnSync(BASH, ['-c', `unset NO_PROXY no_proxy; ${mac} ${setup}\n${code}\nprintf '%s\\n' "$NO_PROXY" "$no_proxy"; export -p | grep -ic '^declare -x no_proxy='`], { encoding: 'utf8' });
      assert.equal(r.status, 0, `${label}: ${r.error ?? r.stderr}`);
      const [upper, lower, exported] = r.stdout.trim().split('\n');
      assert.equal(exported, '2', `${label}: both are passed on to the programs`);
      for (const value of [upper!, lower!]) {
        covers(value, label);
        for (const k of kept) assert.ok(value.split(',').includes(k), `${label}: lost ${k} from ${value}`);
      }
    }
  });

  test(`${name}: the Windows proxy commands keep what was there`, { skip: POWERSHELL ? false : 'no PowerShell here' }, () => {
    const blocks = proxyBlocks().filter((b) => b.lang === 'powershell');
    assert.ok(blocks.length >= 1);
    for (const { code } of blocks) for (const before of ['', 'localhost,10.0.0.0/8']) {
      // setx is replaced, so the test never changes the computer it runs on.
      const script = `function setx($n, $v) { if ($n -ne 'NO_PROXY') { throw $n }; $env:NO_PROXY = $v }; $env:NO_PROXY = '${before}'\n${code}\n[Console]::Out.Write($env:NO_PROXY)`;
      const r = spawnSync(POWERSHELL!, ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8' });
      assert.equal(r.status, 0, String(r.error ?? r.stderr));
      covers(r.stdout, before);
      if (before) assert.ok(r.stdout.startsWith(`${before},`), r.stdout);
    }
  });

  test(`${name}: a system service gets both spellings`, () => {
    for (const { code } of proxyBlocks().filter((b) => b.lang === 'ini')) for (const key of ['NO_PROXY', 'no_proxy']) covers(code.match(new RegExp(`"${key}=([^"]+)"`))?.[1] ?? '', key);
  });
}

test('the Ollama recipe turns the cloud off and rules out the launchers for banned tools', () => {
  const guards = recipes.find((r) => r.frontmatter.target_entry_slug === 'ollama')!.frontmatter.excluded_providers_unreachable_when as Array<{ setting_path: string; must_be_one_of: string[]; must_not_be_one_of: string[] }>;
  assert.deepEqual(guards.find((g) => g.setting_path === 'disable_ollama_cloud')!.must_be_one_of, ['true']);
  // Every name Ollama gives its launchers for OpenAI's and Meta's own tools, at 6f1fe30.
  const launch = guards.find((g) => g.setting_path === 'ollama launch')!.must_not_be_one_of;
  for (const tool of ['codex', 'chatgpt', 'codex-app', 'codex-desktop', 'codex-gui', 'muse', 'muse-code']) assert.ok(launch.includes(tool), tool);
});

test('on Linux, the Ollama recipe turns the cloud off however Ollama is started', () => {
  const page = pageText(readFileSync(recipes.find((r) => r.frontmatter.target_entry_slug === 'ollama')!.file, 'utf8'));
  const linux = page.split('\n## ').find((part) => part.startsWith('1. '))!.split('<TabItem label="Linux">')[1]!.split('</TabItem>')[0]!;
  // Each way of starting it, up to where the other begins, needs its own setting.
  const [service, byHand] = linux.split('`ollama serve`');
  assert.match(service!, /systemctl[\s\S]*OLLAMA_NO_CLOUD=1/);
  assert.match(byHand ?? '', /server\.json[\s\S]*"disable_ollama_cloud": true/);
});

test('a Windows checkout reads the same as any other', () => {
  assert.equal(pageText('0.0.0.0 chatgpt.com\r\n'), '0.0.0.0 chatgpt.com\n');
});
