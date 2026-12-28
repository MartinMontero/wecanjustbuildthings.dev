import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadRows } from './build-catalog.ts';
import { handwrittenPages, isHandwritten } from './lib/handwritten.ts';

const CATALOG = 'src/content/docs/catalog';

test('pages the generator did not write are recognised', () => {
  const slugs = [...handwrittenPages(CATALOG).keys()].sort();
  assert.deepEqual(slugs, ['common-voice', 'index', 'mozilla-data-collective', 'rsky', 'rsky-pds']);
});

test('a full rebuild leaves rsky alone, although its source list still names it', () => {
  assert.match(readFileSync('data/atproto-seed.json', 'utf8'), /"name": "rsky"/);
  assert.deepEqual(loadRows().filter((r) => r.name === 'rsky'), []);
});

test('a different package that shares the name still gets its own page', () => {
  const pages = handwrittenPages(CATALOG);
  assert.equal(isHandwritten({ name: 'rsky', ecosystem: 'rust' }, pages), true);
  assert.equal(isHandwritten({ name: 'rsky', ecosystem: 'js' }, pages), false);
  assert.equal(isHandwritten({ name: 'index', ecosystem: 'js' }, pages), false);
});

test('a page someone rewrites later is protected without being added to a list', () => {
  const dir = mkdtempSync(join(tmpdir(), 'catalog-'));
  try {
    writeFileSync(join(dir, 'zod.mdx'), '---\r\ntitle: zod\r\necosystem: "js"\r\n---\r\n\r\nWritten by a person.\r\n');
    writeFileSync(join(dir, 'made.mdx'), readFileSync(`${CATALOG}/atproto-api.mdx`, 'utf8'));
    const pages = handwrittenPages(dir);
    assert.deepEqual([...pages], [['zod', 'js']]);
    assert.equal(isHandwritten({ name: 'zod', ecosystem: 'js' }, pages), true);
  } finally {
    rmSync(dir, { recursive: true });
  }
  assert.equal(handwrittenPages('no/such/folder').size, 0);
});
