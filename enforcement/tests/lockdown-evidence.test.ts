import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadExcludedOrgs } from '../config.ts';
import type { ToolTest } from '../dependency-check.ts';
import { evidenceProblems, judgeLog } from '../lockdown-evidence.ts';

const tests = JSON.parse(readFileSync('data/tool-tests.json', 'utf8')) as Record<string, ToolTest>;
const pageOf = (slug: string) => readFileSync(`src/content/docs/recipes/${slug}-provider-lockdown.mdx`, 'utf8');
const orgs = loadExcludedOrgs();
const good = readFileSync('docs/tool-tests/evidence/mem0/direct.jsonl', 'utf8');
const contact = (r: object) => `${good}${JSON.stringify(r)}\n`;

test('the published recipes match the sealed runs, and each package is the one the catalog names', () => {
  assert.deepEqual(Object.values(tests).map((t) => t.package).sort(), ['browser-use', 'haystack-ai', 'mem0ai']);
  for (const [slug, t] of Object.entries(tests)) {
    assert.deepEqual(evidenceProblems(slug, t, pageOf(slug), orgs), [], slug);
    assert.match(readFileSync(`src/content/docs/catalog/${slug}.mdx`, 'utf8'), new RegExp(`^dependency_name: "${t.package}"\\r?$`, 'm'), slug);
  }
});

test('a real run without the lockdown fails', () => {
  const problems = judgeLog(readFileSync('enforcement/tests/fixtures/haystack-without-lockdown.jsonl', 'utf8'));
  assert.ok(problems.some((p) => p.includes('api.openai.com')), problems.join('; '));
});

test("a real run of the first Browser Use recipe fails, because trackers it did not name got through", () => {
  const problems = judgeLog(readFileSync('enforcement/tests/fixtures/browser-use-first-recipe.jsonl', 'utf8')).join('; ');
  for (const host of ['t.co', 'analytics.twitter.com', 'pixel.facebook.com', 'www.instagram.com', 's.en25.com', 'eu.oraclecloud.com']) assert.ok(problems.includes(`contacted ${host}`), host);
});

test('any contact beyond this computer and the test pages fails the run', () => {
  assert.deepEqual(judgeLog(good), []);
  for (const [r, says] of [
    [{ kind: 'dns', name: 'api.openai.com' }, 'api.openai.com'],
    [{ kind: 'tls', name: 'us.i.posthog.com' }, 'posthog'],
    [{ kind: 'connect', ip: '1.2.3.4', port: 443 }, '1.2.3.4'],
    [{ kind: 'THROUGH THE PROXY to', name: 'api.x.ai:443' }, 'api.x.ai'],
    [{ kind: 'request', host: 'localhost.evil.com', port: 80, path: '/' }, 'evil'],
    [{ kind: 'request', port: 80, path: '/' }, 'unnamed'],
    [{ kind: 'something new' }, 'something new'],
  ] as const) assert.ok(judgeLog(contact(r)).some((p) => p.includes(says)), says);
  assert.ok(judgeLog(`${good}not json\n`).length > 0);
  assert.ok(judgeLog('').some((p) => p.includes('never asked')), 'an empty log proves nothing');
});

test('evidence stops counting when the recipe, the version, the result or a log changes', () => {
  const dir = mkdtempSync(join(tmpdir(), 'evidence-'));
  try {
    const page = pageOf('mem0');
    const t = { ...tests.mem0!, evidence: join(dir, 'e') };
    const check = (edit: () => void = () => {}, over: Partial<ToolTest> = {}, text = page) => {
      rmSync(t.evidence, { recursive: true, force: true });
      cpSync(tests.mem0!.evidence, t.evidence, { recursive: true });
      edit();
      return evidenceProblems('mem0', { ...t, ...over }, text, orgs).join('; ');
    };
    const change = (file: string, from: string, to: string) => () => {
      const path = join(t.evidence, file), text = readFileSync(path, 'utf8');
      assert.ok(text.includes(from));
      writeFileSync(path, text.replace(from, to));
    };
    assert.equal(check(), '');
    assert.equal(check(undefined, {}, page.replaceAll('\r\n', '\n').replaceAll('\n', '\r\n')), '', 'line endings do not matter');
    assert.match(check(undefined, {}, page.replace('os.environ["MEM0_TELEMETRY"] = "false"', '')), /lockdown\.py has changed/);
    assert.match(check(undefined, {}, page.replace('"provider": "lmstudio"', '"provider": "openai"')), /app\.py has changed/);
    assert.match(check(undefined, {}, page.replace('0.0.0.0 api.x.ai\n', '').replace('0.0.0.0 api.x.ai\r\n', '')), /hosts has changed/);
    assert.match(check(undefined, { version: '2.2.2' }), /not mem0ai 2\.2\.2/);
    assert.match(check(undefined, { package: 'haystack-ai' }), /not haystack-ai/);
    assert.match(check(undefined, { evidence: undefined as never }), /no evidence/);
    assert.match(check(() => cpSync(join(t.evidence, 'direct.txt'), join(t.evidence, 'proxy.txt'))), /proxy: it ran with "proxy none"/);
    assert.match(check(change('direct.txt', ' openai ', ' openai oracledb ')), /installs oracledb, from a company we exclude/);
    assert.match(check(change('direct.txt', ' openai ', ' openai tiktoken ')), /does not block openaipublic/, 'its download address must be blocked too');
    assert.match(check(change('direct.txt', 'installed ', 'gone ')), /list of installed packages is missing/);
    assert.match(check(change('proxy.txt', 'exit 0', 'exit 1')), /proxy: the program did not finish/);
    assert.match(check(() => rmSync(join(t.evidence, 'proxy.jsonl'))), /proxy: the record of the run is missing/);
    assert.match(evidenceProblems('mem0', { ...tests.mem0!, evidence: tests.haystack!.evidence }, page, orgs).join(), /not mem0ai/, "another tool's evidence");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
