import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadExcludedOrgs, loadProviderSignals } from '../config.ts';
import { compileSignals, scanText, runLayer3OnTree } from '../layer3-provider-strings/scanner.ts';

const signals = loadProviderSignals();
const compiled = compileSignals(signals);

test('detects OpenAI SDK imports', () => {
  const js = scanText(`import OpenAI from "openai";\nconst c = new OpenAI();\n`, 'a.ts', compiled);
  assert.ok(js.some((f) => f.org_key === 'openai' && f.signal_kind === 'import'));

  const py = scanText(`import openai\nclient = openai.OpenAI()\n`, 'a.py', compiled);
  assert.ok(py.some((f) => f.org_key === 'openai' && f.signal_kind === 'import'));
});

test('detects endpoints and config keys', () => {
  const env = scanText(`OPENAI_API_KEY=sk-xxxx\nXAI_API_KEY=xai-yyy\n`, '.env', compiled);
  assert.ok(env.some((f) => f.org_key === 'openai' && f.signal_kind === 'config_key'));
  assert.ok(env.some((f) => f.org_key === 'xai' && f.signal_kind === 'config_key'));

  const code = scanText(`const url = "https://api.openai.com/v1/chat";\n`, 'a.ts', compiled);
  assert.ok(code.some((f) => f.org_key === 'openai' && f.signal_kind === 'endpoint'));
});

test('endpoint matching is case-insensitive (DNS hosts)', () => {
  // DNS hostnames are case-insensitive, so an upper/mixed-case spelling of an
  // excluded host must still be caught — otherwise it is a trivial evasion.
  // api.grok.com is an xAI endpoint in the signal set.
  const code = scanText(`fetch("https://API.GROK.COM/v1/messages");\n`, 'a.ts', compiled);
  assert.ok(code.some((f) => f.org_key === 'xai' && f.signal_kind === 'endpoint'));
});

test('detects the addresses Meta and OpenAI use to collect data from a page or app', () => {
  const cases: Array<[string, string]> = [
    ['https://connect.facebook.net/en_US/fbevents.js', 'meta'], // the Meta Pixel and login script
    ['https://www.facebook.com/tr?id=1&ev=PageView', 'meta'], // the Pixel without JavaScript
    ['https://www.facebook.com/tr/?id=1&ev=PageView', 'meta'],
    ['https://api.llama.com/v1/chat', 'meta'],
    ['https://llama.developer.meta.com/x', 'meta'],
    ['https://chatgpt.com/backend-api/codex', 'openai'],
    ['https://iaas.us-ashburn-1.oraclecloud.com/20160918/instances', 'oracle'],
    ['https://api.x.com/2/tweets', 'xai'],
    ['https://api.twitter.com/2/tweets', 'xai'],
    ['https://platform.twitter.com/widgets.js', 'xai'], // embedded posts and buttons
    ['https://static.ads-twitter.com/uwt.js', 'xai'], // the X ad pixel
    ['https://graph.mapillary.com/images', 'meta'], // Mapillary is Meta's
  ];
  for (const [url, org] of cases) {
    const found = scanText(`load("${url}");\n`, 'a.ts', compiled);
    assert.ok(found.some((f) => f.org_key === org && f.signal_kind === 'endpoint'), url);
  }
  // An ordinary link to a page is not a data-collecting address.
  assert.equal(scanText('href="https://www.facebook.com/groups/tenants"\n', 'a.ts', compiled).length, 0);
  assert.equal(scanText('href="https://x.com/someone"\n', 'a.ts', compiled).length, 0);
  assert.equal(scanText('href="https://www.meta.com/about"\n', 'a.ts', compiled).length, 0);
  assert.equal(scanText('fetch("https://api.x.community/v1")\n', 'a.ts', compiled).length, 0);
  assert.equal(scanText('fetch("https://api.openai.com.example.org/v1")\n', 'a.ts', compiled).length, 0);
  assert.ok(scanText('It calls api.openai.com.\n', 'a.ts', compiled).length > 0);
});

test('detects Meta business SDK import', () => {
  const py = scanText(`from facebook_business.api import FacebookAdsApi\n`, 'a.py', compiled);
  assert.ok(py.some((f) => f.org_key === 'meta' && f.signal_kind === 'import'));
});

test('every JavaScript package on the blocklist is caught however it is imported', () => {
  for (const org of loadExcludedOrgs()) {
    for (const name of [...org.npm_packages, ...org.npm_scopes.map((s) => `${s}/some-package`)]) {
      const forms = [
        `import { Client } from '${name}';`, `import "${name}";`, `export * from "${name}";`,
        `const c = require('${name}');`, `const c = await import("${name}");`, `import x from '${name}/sub/path';`,
      ];
      for (const line of forms) {
        assert.ok(scanText(line, 'a.ts', compiled).some((f) => f.org_key === org.key && f.signal_kind === 'import'), line);
      }
    }
  }
  for (const line of ["import x from 'openai-compatible-thing';", "import x from '@xstate/react';", "import x from 'react';", "import x from 'twitter-api-v2';"]) {
    assert.deepEqual(scanText(line, 'a.ts', compiled), [], line);
  }
});

test("X's own packages are caught in Python, Ruby, Kotlin and Go", () => {
  const lines = [
    'from xdk import Client', 'import xdk', 'from twitter_ads.client import Client', 'import xai_sdk',
    "require 'twitter-ads'", 'require "twitter-text"', "require 'xdk'",
    'import com.twitter.twittertext.Extractor', 'import com.x.sdk.Client', '\t"github.com/twitter/x/y"', 'import "github.com/xdevplatform/xdk-go"',
  ];
  for (const line of lines) {
    assert.ok(scanText(line, 'a', compiled).some((f) => f.org_key === 'xai' && f.signal_kind === 'import'), line);
  }
  assert.deepEqual(scanText('import com.xebia.Tool', 'a.kt', compiled), []);
});

test('a page or template with a tracker in it is scanned, and so is a .env file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'enforce-'));
  try {
    const embed = '<script async src="https://platform.twitter.com/widgets.js"></script>\n';
    const names = ['index.html', 'old.HTM', 'Page.astro', 'Card.svelte', 'App.vue', 'mail.hbs', 'view.ejs', 'base.njk', 'show.erb', 'base.j2', 'list.liquid', 'home.twig'];
    for (const name of names) writeFileSync(join(dir, name), embed);
    writeFileSync(join(dir, '.env'), 'XAI_API_KEY=x\n');
    writeFileSync(join(dir, '.env.local'), 'XAI_API_KEY=x\n');
    writeFileSync(join(dir, 'README.md'), embed);
    const report = runLayer3OnTree(dir, signals);
    const found = new Set(report.findings.map((f) => f.file.replace(/^.*[\\/]/, '')));
    assert.deepEqual([...found].sort(), [...names, '.env', '.env.local'].sort());
    assert.equal(report.scanned, names.length + 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('clean code produces no findings', () => {
  const clean = scanText(`import { z } from "zod";\nimport { Agent } from "@atproto/api";\n`, 'a.ts', compiled);
  assert.equal(clean.length, 0);
});

test('runLayer3OnTree scans code/config and ignores build dirs', () => {
  const dir = mkdtempSync(join(tmpdir(), 'wcb-l3-'));
  try {
    mkdirSync(join(dir, 'src'), { recursive: true });
    writeFileSync(join(dir, 'src', 'app.ts'), `import OpenAI from "openai";\n`);
    mkdirSync(join(dir, 'node_modules', 'x'), { recursive: true });
    writeFileSync(join(dir, 'node_modules', 'x', 'index.js'), `import OpenAI from "openai";\n`);
    const report = runLayer3OnTree(dir, signals);
    assert.equal(report.status, 'block');
    assert.equal(report.findings.length, 1, 'node_modules must be ignored');
    assert.equal(report.findings[0]!.org_key, 'openai');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
