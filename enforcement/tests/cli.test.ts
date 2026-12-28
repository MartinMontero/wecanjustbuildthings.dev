import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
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

test('checking a catalog without its dependency record says what was left out', () => {
  withCatalog(['openai'], (catalog, _deps, reports) => {
    assert.match(runCli(['layer1', '--catalog', catalog], reports).stdout, /--dependencies/);
  });
});
