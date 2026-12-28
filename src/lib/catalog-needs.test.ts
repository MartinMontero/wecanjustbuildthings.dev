import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { APP_FRAMEWORKS, NEEDS, NEED_CATEGORY, toolsForNeed, type NeedItem } from './catalog-needs.ts';
import { hasDescription } from './catalog-filter.ts';

const item = (over: Partial<NeedItem>): NeedItem => ({
  name: 'x', kind: 'tool', ecosystem: 'js', category: 'Databases & Storage', protocols: ['general'],
  verification: 'verified', advisory: null, uses: 0, desc: 'Keeps records.', ...over,
});

/** The published entries, read the way /catalog.json builds them. */
const DIR = 'src/content/docs/catalog/';
const files = [...readdirSync(DIR), ...readdirSync(`${DIR}datasets`).map((f) => `datasets/${f}`)];
const real: NeedItem[] = files.filter((f) => f.endsWith('.mdx') && f !== 'index.mdx').flatMap((f) => {
  const fm = readFileSync(DIR + f, 'utf8').split(/^---\r?$/m)[1] ?? '';
  const g = (k: string) => { const v = new RegExp(`^${k}: (.*?)\\r?$`, 'm').exec(fm)?.[1]; try { return v === undefined ? undefined : JSON.parse(v); } catch { return v; } };
  if (!g('entry_type')) return [];
  return [item({ name: g('dependency_name') ?? g('title'), kind: g('entry_type') === 'dataset' ? 'dataset' : 'tool', ecosystem: g('ecosystem') ?? 'other', category: g('category') ?? '', protocols: g('protocols') ?? [], verification: g('verification_status') ?? 'under_review', advisory: g('origin_advisory') ?? null, uses: g('aos_repos_using') ?? 0, desc: g('what_it_does') ?? '' })];
});

test('a description that only repeats the name and category does not count', () => {
  assert.equal(hasDescription(item({ name: 'node-fetch', category: 'Misc & Everything Else', desc: 'node-fetch — Misc & Everything Else (js).' })), false);
  assert.equal(hasDescription(item({ desc: '' })), false);
  assert.equal(hasDescription(item({ name: 'atproto (dart)', ecosystem: 'dart', category: 'Frameworks & Libraries', desc: "atproto.dart: the core Dart/Flutter AT Protocol SDK (by Shinya Kato)." })), true);
  // The shown name can carry a language, while the description has the plain name.
  assert.equal(hasDescription(item({ name: 'a (dart)', ecosystem: 'dart', category: 'C', desc: 'a — C (dart).' })), false);
});

test('a need lists verified tools first, origin-flagged ones last, and leaves out the rest', () => {
  const names = toolsForNeed('storage', [
    item({ name: 'flagged', advisory: 'meta', uses: 99 }),
    item({ name: 'pending', verification: 'under_review', uses: 50 }),
    item({ name: 'less used', uses: 1 }),
    item({ name: 'most used', uses: 9 }),
    item({ name: 'blocked', verification: 'blocked' }),
    item({ name: 'no words', desc: 'no words — Databases & Storage (js).' }),
    item({ name: 'ended', desc: 'Discontinued. Use another.' }),
    item({ name: 'elsewhere', category: 'Testing & QA' }),
    item({ name: 'data', kind: 'dataset' }),
  ]).map((i) => i.name);
  assert.deepEqual(names, ['most used', 'less used', 'pending', 'flagged']);
});

test('building the app starts with the frameworks Build itself offers', () => {
  const app = (over: Partial<NeedItem>) => item({ category: 'Frameworks & Libraries', ...over });
  const names = toolsForNeed('app', [
    app({ name: 'helper', uses: 99 }), app({ name: 'react', advisory: 'meta', uses: 50 }),
    app({ name: 'astro', category: 'Dev Environment & Tooling' }),
    app({ name: '@sveltejs/kit', category: 'Hosting Infra & Deploy', verification: 'under_review' }),
  ]).map((i) => i.name);
  assert.deepEqual(names, ['@sveltejs/kit', 'astro', 'helper', 'react']);
  assert.ok(APP_FRAMEWORKS.includes(toolsForNeed('app', real)[0]!.name));
});

test('open networks and open data are found by tag and by kind', () => {
  const all = [item({ name: 'net', protocols: ['atproto'], category: 'Any' }), item({ name: 'set', kind: 'dataset', protocols: ['atproto'] })];
  assert.deepEqual(toolsForNeed('network', all).map((i) => i.name), ['net']);
  assert.deepEqual(toolsForNeed('data', all).map((i) => i.name), ['set']);
});

test('every need has at least 3 results in the real catalog', () => {
  assert.equal(NEEDS.length, 9);
  assert.ok(real.length > 2000, `${real.length} entries read`);
  for (const need of NEEDS) {
    const n = toolsForNeed(need, real).length;
    assert.ok(n >= 3, `${need}: ${n}`);
  }
  for (const c of Object.values(NEED_CATEGORY)) assert.ok(real.some((i) => i.category === c), c);
});
