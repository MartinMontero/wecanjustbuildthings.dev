import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { REMOVED, isRemoved } from './lib/removed.ts';

test('a removed tool cannot be brought back by the import', () => {
  assert.equal(isRemoved({ name: 'rocksdb', ecosystem: 'rust' }), true);
  assert.equal(isRemoved({ name: 'ZSTD', ecosystem: 'rust' }), true);
  assert.equal(isRemoved({ name: 'rocksdb', ecosystem: 'go' }), false, 'another package with the same name is judged on its own');
  assert.equal(isRemoved({ name: 'serde', ecosystem: 'rust' }), false);
});

test('every removed tool has a reason, and no page', () => {
  assert.ok(REMOVED.length >= 2);
  for (const r of REMOVED) {
    assert.ok(r.reason.length > 20, r.name);
    assert.equal(existsSync(`src/content/docs/catalog/${r.name}.mdx`), false, `${r.name} still has a page`);
  }
});
