import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Regression coverage for the CLI's work-state / exit-code contract (issue #1):
// `layer1 --tree <clean>` scanned manifests cleanly but exited 2 ("Nothing was
// scanned") because the tree branch never set didWork. CI's dogfood step
// (`layer1 --tree . && layer2 --tree .`) therefore failed on a clean repo.

const cli = join(dirname(fileURLToPath(import.meta.url)), '..', 'cli.ts');

function runCli(args: string[], reportDir: string) {
  // cwd stays the repo root so `--import tsx` resolves from node_modules; reports
  // are redirected into a temp dir so the run never touches the repo.
  mkdirSync(reportDir, { recursive: true });
  return spawnSync(process.execPath, ['--import', 'tsx', cli, ...args, '--report-dir', reportDir], { encoding: 'utf8' });
}

test('layer1 --tree on a clean manifest tree exits 0 (didWork set on the tree branch)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'enf-cli-'));
  try {
    writeFileSync(join(dir, 'package.json'), JSON.stringify({ name: 'sample', dependencies: { zod: '^3.0.0' } }));
    const r = runCli(['layer1', '--tree', dir], join(dir, 'reports'));
    assert.equal(r.status, 0, `expected exit 0\nstdout:\n${r.stdout}\nstderr:\n${r.stderr}`);
    assert.match(r.stdout, /manifests clean/);
    assert.doesNotMatch(r.stdout, /Nothing was scanned/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('layer1 with no scan target still exits 2 (empty-command guard preserved)', () => {
  const dir = mkdtempSync(join(tmpdir(), 'enf-cli-'));
  try {
    const r = runCli(['layer1'], join(dir, 'reports'));
    assert.equal(r.status, 2);
    assert.match(r.stdout, /Nothing was scanned/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

function withCatalog(requires: string[] | null, run: (catalog: string, deps: string, reports: string) => void) {
  const dir = mkdtempSync(join(tmpdir(), 'enf-cli-'));
  try {
    mkdirSync(join(dir, 'catalog'));
    writeFileSync(join(dir, 'catalog', 'sample.mdx'), '---\ntitle: Sample\nentry_type: tool\ndependency_name: sample\necosystem: py\n---\n');
    const tools = requires ? { sample: { package: 'sample', version: '1.0.0', checked: new Date().toISOString().slice(0, 10), depth: 'all', requires } } : {};
    writeFileSync(join(dir, 'deps.json'), JSON.stringify({ tools }));
    run(join(dir, 'catalog'), join(dir, 'deps.json'), join(dir, 'reports'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('a catalog tool that needs an excluded package fails the run, and nothing can wave it through', () => {
  withCatalog(['openai'], (catalog, deps, reports) => {
    const review = join(catalog, '..', 'review.json');
    writeFileSync(review, JSON.stringify([{ slug: 'sample' }]));
    for (const extra of [[], ['--review', review]]) {
      const r = runCli(['layer1', '--catalog', catalog, '--dependencies', deps, ...extra], reports);
      assert.equal(r.status, 1, r.stdout + r.stderr);
    }
  });
  withCatalog(['pydantic'], (catalog, deps, reports) => assert.equal(runCli(['layer1', '--catalog', catalog, '--dependencies', deps], reports).status, 0));
});

test('a tested lockdown lets one tool through, and losing any part of it fails the run', () => {
  const dir = mkdtempSync(join(tmpdir(), 'enf-cli-'));
  try {
    for (const d of ['catalog', 'recipes']) mkdirSync(join(dir, d));
    const page = readFileSync('src/content/docs/recipes/mem0-provider-lockdown.mdx', 'utf8');
    const write = (over: { version?: string; page?: string | null; report?: string; evidence?: string; agnostic?: boolean } = {}) => {
      writeFileSync(join(dir, 'catalog', 'mem0.mdx'), `---\ntitle: Mem0\nentry_type: tool\ndependency_name: Mem0\necosystem: py\nprovider_agnostic: ${over.agnostic ?? true}\n---\n`);
      writeFileSync(join(dir, 'deps.json'), JSON.stringify({ tools: { mem0: { package: 'mem0ai', version: over.version ?? '2.2.1', checked: new Date().toISOString().slice(0, 10), depth: 'all', requires: ['openai'] } } }));
      writeFileSync(join(dir, 'report.md'), 'We ran mem0ai 2.2.1.');
      cpSync('docs/tool-tests/evidence/mem0', join(dir, 'evidence'), { recursive: true });
      writeFileSync(join(dir, 'tests.json'), JSON.stringify({ mem0: { package: 'mem0ai', version: '2.2.1', tested: '2026-12-29', report: over.report ?? join(dir, 'report.md'), evidence: over.evidence ?? join(dir, 'evidence') } }));
      rmSync(join(dir, 'recipes', 'mem0.mdx'), { force: true });
      if (over.page !== null) writeFileSync(join(dir, 'recipes', 'mem0.mdx'), over.page ?? page);
    };
    const base = ['layer1', '--catalog', join(dir, 'catalog'), '--dependencies', join(dir, 'deps.json')];
    const full = [...base, '--recipes', join(dir, 'recipes'), '--tool-tests', join(dir, 'tests.json')];
    const status = (args = full) => runCli(args, join(dir, 'reports')).status;
    write();
    const ok = runCli(full, join(dir, 'reports'));
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    assert.match(ok.stdout, /mem0.*lockdown recipe/, 'the run says who came in this way');
    assert.equal(status(base), 1, 'without the recipes and the tests');
    assert.equal(status([...base, '--recipes', join(dir, 'recipes')]), 1, 'without the tests');
    for (const [why, over] of [
      ['a new version', { version: '2.2.2' }],
      ['no recipe', { page: null }],
      ['a recipe that forgets OpenAI', { page: page.replaceAll('openai, xai, meta, oracle', 'xai, meta, oracle') }],
      ['a tool not marked as having a model setting', { agnostic: false }],
      ['no report', { report: join(dir, 'gone.md') }],
      ['a report but no record of the runs', { evidence: join(dir, 'gone') }],
      ["another tool's runs", { evidence: resolve('docs/tool-tests/evidence/haystack') }],
      ['a recipe changed since the test', { page: page.replace('"MEM0_TELEMETRY"] = "false"', '"MEM0_TELEMETRY"] = "true"') }],
    ] as const) {
      write(over);
      assert.equal(status(), 1, why);
    }
    write();
    writeFileSync(join(dir, 'report.md'), 'mem0ai 2.2.1 failed. The recipe was not used.');
    writeFileSync(join(dir, 'evidence', 'direct.txt'), 'package mem0ai 2.2.1\nexit 1\n');
    assert.equal(status(), 1, 'a failed run, whatever the report says');
    writeFileSync(join(dir, 'tests.json'), 'not json');
    assert.equal(status(), 1, 'an unreadable list of tests');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('checking a catalog without its dependency record says what was left out', () => {
  withCatalog(['openai'], (catalog, _deps, reports) => {
    assert.match(runCli(['layer1', '--catalog', catalog], reports).stdout, /--dependencies/);
  });
});
