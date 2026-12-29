import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { HandoffPiece } from './schema.ts';
import { parseHandoff } from './schema.ts';
import { reconcile, type CatalogItem } from './reconcile.ts';
import { readDocEntries } from '../../../enforcement/frontmatter.ts';
import { loadExcludedOrgs, loadProviderSignals } from '../../../enforcement/config.ts';

const root = (p: string) => fileURLToPath(new URL(`../../../${p}`, import.meta.url));
const json = <T>(p: string): T => JSON.parse(readFileSync(root(p), 'utf8')) as T;
const { starting_points: points } = json<{ starting_points: { id: string; pieces: Pick<HandoffPiece, 'source_id' | 'title' | 'url' | 'kind' | 'role'>[] }[] }>('spec/handoff/fixtures/starting-points.json');

// The real Catalog, with the fields src/pages/catalog.json.ts takes from each page.
const text = (v: unknown) => (typeof v === 'string' ? v : null);
const saved = json<{ tools: Record<string, { depth: string } | undefined> }>('data/catalog-dependencies.json').tools;
const TOOLS = new Set(['tool', 'framework', 'library', 'service', 'protocol']);
const catalog: CatalogItem[] = readDocEntries(root('src/content/docs/catalog'))
  .filter((e) => TOOLS.has(String(e.frontmatter.entry_type)))
  .map((e) => {
    const slug = e.file.replace(/\\/g, '/').split('/').pop()!.replace(/\.mdx?$/, '');
    return {
      name: String(e.frontmatter.dependency_name), url: `/catalog/${slug}/`, kind: 'tool',
      repo: text(e.frontmatter.repo_url), registry: text(e.frontmatter.registry_url), homepage: text(e.frontmatter.homepage_url),
      verification: text(e.frontmatter.verification_status) ?? 'under_review', advisory: text(e.frontmatter.origin_advisory),
      deps: saved[slug]?.depth ?? null,
    };
  });
const policy = { orgs: loadExcludedOrgs(), signals: loadProviderSignals() };
const parsed = parseHandoff(readFileSync(root('spec/handoff/fixtures/valid-minimal.json'), 'utf8'));
assert.ok(parsed.ok);
const check = (pieces: (typeof points)[number]['pieces']) =>
  reconcile({ handoff: { ...parsed.handoff, pieces: pieces.map((p) => ({ ...p, license: null, org: null })) }, catalog, policy }).pieces;

test('the list covers the six starting points', () => {
  assert.deepEqual(points.map((p) => p.id), ['private', 'docs', 'assistant', 'place', 'teach', 'trust']);
  assert.ok(catalog.length > 1000);
});

for (const p of points) {
  test(`starting point "${p.id}": every tool it suggests can carry over`, () => {
    const stuck = check(p.pieces).filter((x) => x.role === 'dependency' && !/^matched_/.test(x.status)).map((x) => `${x.source_id}: ${x.status}`);
    assert.deepEqual(stuck, []);
  });

  test(`starting point "${p.id}": nothing it suggests, even to read, belongs to a banned company`, () => {
    const blocked = check(p.pieces.map((x) => ({ ...x, role: 'dependency' as const }))).filter((x) => x.status === 'blocked').map((x) => x.source_id);
    assert.deepEqual(blocked, []);
  });
}
