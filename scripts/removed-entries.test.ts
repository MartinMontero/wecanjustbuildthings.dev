import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { loadExcludedOrgs } from '../enforcement/config.ts';
import { loadRows } from './build-catalog.ts';
import { originOf } from './lib/origin.ts';
import { REMOVED, isRemoved } from './lib/removed.ts';

test('a removed tool cannot be brought back by the import', () => {
  assert.equal(isRemoved({ name: 'rocksdb', ecosystem: 'rust' }), true);
  assert.equal(isRemoved({ name: 'ZSTD', ecosystem: 'rust' }), true);
  assert.equal(isRemoved({ name: 'rocksdb', ecosystem: 'go' }), false, 'another package with the same name is judged on its own');
  assert.equal(isRemoved({ name: 'serde', ecosystem: 'rust' }), false);
});

test('a full rebuild leaves removed tools out, although its source list still names them', () => {
  const source = readFileSync('data/aos-dependency-audit.csv', 'utf8');
  assert.match(source, /^zstandard,py,/m);
  const rows = loadRows();
  assert.ok(rows.length > 1000);
  assert.deepEqual(rows.filter(isRemoved).map((r) => r.name), []);
});

test('Python zstandard bundles the same Meta code as Rust zstd', () => {
  assert.equal(isRemoved({ name: 'zstandard', ecosystem: 'py' }), true);
});

test('a library Meta made keeps its label when its repository moves to another account', () => {
  const orgs = loadExcludedOrgs();
  const dir = 'src/content/docs/catalog';
  const labelled = readdirSync(dir)
    .filter((f) => f.endsWith('.mdx'))
    .map((f) => readFileSync(`${dir}/${f}`, 'utf8'))
    .filter((t) => /^origin_advisory: "meta"$/m.test(t))
    .map((t) => ({ name: /^dependency_name: "(.*)"$/m.exec(t)![1]!, ecosystem: /^ecosystem: "(.*)"$/m.exec(t)![1]! }));
  assert.ok(labelled.length >= 12);
  for (const row of labelled) assert.equal(originOf(row, 'react', orgs), 'meta', row.name);
  assert.equal(originOf({ name: 'react', ecosystem: 'js' }, undefined, orgs), 'meta');
  assert.equal(originOf({ name: 'some-new-tool', ecosystem: 'js' }, 'facebook', orgs), 'meta');
  assert.equal(originOf({ name: 'react-hook-form', ecosystem: 'js' }, 'react-hook-form', orgs), undefined);
});

test('every removed tool has a reason, and no page', () => {
  assert.ok(REMOVED.length >= 2);
  for (const r of REMOVED) {
    assert.ok(r.reason.length > 20, r.name);
    assert.equal(existsSync(`src/content/docs/catalog/${r.name}.mdx`), false, `${r.name} still has a page`);
  }
});
