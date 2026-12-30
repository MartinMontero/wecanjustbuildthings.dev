import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import { dependencyNote, eligibleForStack, autoPickable, advisoryRank, pinnedDependencies, receiptLine, hasVerifiedReceipt, uniqueNames, resolveSeed } from './studio-stack.ts';

test('pinnedDependencies pins to each entry\'s recorded version, not "latest" (#3)', () => {
  const deps = [
    { name: '@atproto/api', version: '2.23.5' },
    { name: '@noble/hashes', version: '1.4.0' },
    { name: 'v-prefixed', version: 'v1.0.1' }, // leading v stripped
    { name: 'no-version-pkg', version: null },
  ];
  const out = pinnedDependencies(deps);
  assert.equal(out['@atproto/api'], '2.23.5'); // EXACT pin (not a ^range, not "latest")
  assert.equal(out['@noble/hashes'], '1.4.0');
  assert.equal(out['v-prefixed'], '1.0.1'); // leading v stripped, exact
  // only entries with no recorded version fall back
  assert.equal(out['no-version-pkg'], 'latest');
  // when every entry has a version, no "latest" is emitted at all
  const all = pinnedDependencies([{ name: 'a', version: '1.0.0' }]);
  assert.ok(!Object.values(all).includes('latest'));
});

test('pinnedDependencies trims surrounding whitespace before stripping the v prefix', () => {
  const out = pinnedDependencies([
    { name: 'spacey', version: '  v1.2.3  ' }, // trimmed first → v stripped → valid range
    { name: 'blank', version: '   ' }, // whitespace-only → no version → latest
  ]);
  assert.equal(out['spacey'], '1.2.3'); // trimmed, v-stripped, exact (not 'v1.2.3' or ' 1.2.3 ')
  assert.equal(out['blank'], 'latest');
});

test('eligibleForStack treats a candidate with no kind/verification as eligible', () => {
  // most catalog tools omit these; absence must not exclude them from a stack
  assert.ok(eligibleForStack({}));
  assert.ok(eligibleForStack({ kind: 'tool' }));
});

test('eligibleForStack admits verified AND under_review, excludes blocked + datasets (#4)', () => {
  assert.ok(eligibleForStack({ kind: 'tool', verification: 'verified' }));
  // under_review passed automated policy screening — eligible, labelled, not excluded
  assert.ok(eligibleForStack({ kind: 'tool', verification: 'under_review' }));
  // blocked failed — never recommended
  assert.ok(!eligibleForStack({ kind: 'tool', verification: 'blocked' }));
  // datasets are never part of a stack
  assert.ok(!eligibleForStack({ kind: 'dataset', verification: 'verified' }));
});

test('autoPickable forbids advisory tools as the default pick (react is never the default)', () => {
  assert.ok(autoPickable({ kind: 'tool', verification: 'verified', advisory: null }));
  assert.ok(autoPickable({ kind: 'tool', verification: 'under_review', advisory: null }));
  // Meta-origin (verified, advisory) — eligible but not auto-picked
  assert.ok(!autoPickable({ kind: 'tool', verification: 'verified', advisory: 'meta' }));
});

test('a tool that has to be locked down first is never picked for the builder', () => {
  assert.equal(autoPickable({ kind: 'tool', verification: 'verified', deps: 'all', providerAgnostic: true }), false);
  assert.ok(eligibleForStack({ kind: 'tool', verification: 'verified', providerAgnostic: true, lockdownRecipe: null }), 'they can still choose it');
  assert.ok(!eligibleForStack({ kind: 'tool', verification: 'verified', lockdownRecipe: '/recipes/mem0-provider-lockdown/' }), 'safe only with a recipe the project cannot carry');
});

test('advisoryRank orders advisory tools last', () => {
  assert.equal(advisoryRank({ advisory: null }), 0);
  assert.equal(advisoryRank({ advisory: 'meta' }), 1);
});

// ---- Movement 2: receipts travel into the DOWNLOADED artifacts ----

test('receiptLine renders the license-at-commit claim, sha shortened to 7', () => {
  const r = { license: 'MIT', commit: '58b5ca6f00e30a9d1c9e2b7d', licenseUrl: 'https://x.example/LICENSE', verification: 'verified' };
  assert.equal(receiptLine(r, 'plain'), ' — license MIT verified at 58b5ca6');
  assert.equal(receiptLine(r, 'markdown'), ' — [license MIT verified at 58b5ca6](https://x.example/LICENSE)');
});

test('receiptLine markdown without a source URL falls back to unlinked text', () => {
  assert.equal(
    receiptLine({ license: 'MIT', commit: 'abcdef1234', verification: 'verified' }, 'markdown'),
    ' — license MIT verified at abcdef1',
  );
});

test('receiptLine never fabricates: no commit → honest pending note (or nothing)', () => {
  // license recorded but not pinned at a commit → pending, no "verified" claim
  assert.equal(receiptLine({ license: 'MIT', commit: null }, 'plain'), ' — license MIT (verification pending)');
  assert.equal(receiptLine({ license: 'MIT' }, 'markdown'), ' — license MIT (verification pending)');
  // nothing recorded → nothing claimed
  assert.equal(receiptLine({}, 'plain'), '');
  assert.equal(receiptLine({ license: '  ', commit: '' }, 'markdown'), '');
});

test('receiptLine tolerates a missing license on a pinned commit', () => {
  assert.equal(receiptLine({ commit: '1234567890', verification: 'verified' }, 'plain'), ' — license verified at 1234567');
});

// ---- Phase 5: an encrypted-messaging stack assembles in Build Studio ----
// Build Studio fetches /catalog.json (src/pages/catalog.json.ts maps it from the
// catalog content collection) and keeps only eligibleForStack() entries. This test
// reads the SAME frontmatter, maps it the same way, and asserts the atproto-tagged
// MLS cluster lands in the capability pools the blueprint draws from — so an
// "encrypted group messaging" intent really can assemble an MLS-based stack. It locks
// the protocol tagging: untag or block any of these and Build Studio quietly
// stops offering them, and this fails.
interface CatItem { name: string; category: string; protocols: string[]; verification: string; advisory: string | null; kind: string; }
function loadEntry(file: string): CatItem {
  const path = fileURLToPath(new URL(`../content/docs/catalog/${file}`, import.meta.url));
  const m = readFileSync(path, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/);
  assert.ok(m, `${file} must have YAML frontmatter`);
  const fm = yaml.load(m![1]) as Record<string, unknown>;
  // Mirrors the field mapping in src/pages/catalog.json.ts exactly.
  return {
    name: (fm.dependency_name as string) ?? (fm.title as string),
    category: (fm.category as string) ?? 'Misc & Everything Else',
    protocols: (fm.protocols as string[]) ?? [],
    verification: (fm.verification_status as string) ?? 'under_review',
    advisory: (fm.origin_advisory as string) ?? null,
    kind: fm.entry_type === 'dataset' ? 'dataset' : 'tool',
  };
}
// The pieces an "encrypted group messaging on AT Protocol" build leans on.
const CLUSTER = {
  atprotoApi: loadEntry('atproto-api.mdx'),      // connect: the AT Protocol client
  openmls: loadEntry('openmls.mdx'),             // privacy: the Rust MLS core
  tsmls: loadEntry('ts-mls.mdx'),                // privacy: the JS MLS option
};

test('Build Studio: every piece of the MLS secure-messaging stack is eligible for a generated stack', () => {
  for (const [k, it] of Object.entries(CLUSTER)) {
    assert.ok(eligibleForStack(it), `${k} (${it.name}) must be eligibleForStack — Build Studio filters the rest out`);
  }
});

test('Build Studio: an atproto secure-messaging intent finds an auto-pickable MLS privacy layer', () => {
  // The blueprint's `privacy` capability draws from category 'Security & Privacy',
  // ranking atproto-tagged options first. The MLS layer must be in that pool AND be a
  // DEFAULT-able (non-advisory) pick — not buried behind an advisory warning.
  const it = CLUSTER.openmls;
  assert.equal(it.category, 'Security & Privacy', `${it.name} feeds the privacy capability`);
  assert.ok(it.protocols.includes('atproto'), `${it.name} must be atproto-tagged to rank in an atproto build`);
  assert.ok(autoPickable(it), `${it.name} must be auto-pickable so the blueprint can default to it`);
  assert.equal(advisoryRank(it), 0);
  assert.ok(CLUSTER.tsmls.protocols.includes('atproto')); // the JS-side MLS alternative
});

test('Build Studio: the connect piece is atproto-tagged', () => {
  assert.equal(CLUSTER.atprotoApi.name, '@atproto/api'); // named by the connect capability
  assert.ok(CLUSTER.atprotoApi.protocols.includes('atproto'));
});

test('only a finished review with a recorded commit counts as a verified licence', () => {
  assert.equal(hasVerifiedReceipt({ verification: 'verified', commit: 'abc1234' }), true);
  assert.equal(hasVerifiedReceipt({ verification: 'under_review', commit: 'abc1234' }), false);
  assert.equal(hasVerifiedReceipt({ verification: 'verified', commit: null }), false);
  assert.equal(hasVerifiedReceipt({ commit: 'abc1234' }), false);
});

test('receiptLine never says verified for a tool still under review', () => {
  const r = { license: 'MIT', commit: 'abc1234def', licenseUrl: 'https://example.org/LICENSE', verification: 'under_review' };
  for (const style of ['markdown', 'plain'] as const) assert.equal(receiptLine(r, style), ' — license MIT (verification pending)');
});

test('uniqueNames tells same-named entries apart, and leaves an npm name alone', () => {
  const names = uniqueNames([
    { name: 'a', url: '/1', ecosystem: 'dart' }, { name: 'a', url: '/2', ecosystem: 'js' }, { name: 'b', url: '/3', ecosystem: 'py' },
  ]);
  assert.deepEqual([...names], [['/1', 'a (dart)'], ['/2', 'a'], ['/3', 'b']]);
});

test('a page address finds that exact tool, and a plain name still works', () => {
  const items = [
    { name: 'atproto', url: '/catalog/atproto/', ecosystem: 'py' },
    { name: 'atproto', url: '/catalog/atproto-dart/', ecosystem: 'dart' },
    { name: '@atproto/api', url: '/catalog/atproto-api/', ecosystem: 'js' },
  ];
  assert.equal(resolveSeed('/catalog/atproto-dart/', items), 'atproto (dart)');
  assert.equal(resolveSeed('/es/catalog/atproto-dart/', items), 'atproto (dart)');
  assert.equal(resolveSeed('/ar/catalog/atproto-dart', items), 'atproto (dart)');
  assert.equal(resolveSeed('atproto', items), 'atproto');
  assert.equal(resolveSeed('atproto (dart)', items), 'atproto (dart)');
  assert.equal(resolveSeed('@atproto/api', items), '@atproto/api');
  assert.equal(resolveSeed('nothing-like-this', items), null);
  assert.equal(resolveSeed('/catalog/nothing/', items), null);
});

test('a starter pins the version whose dependencies were checked', () => {
  assert.deepEqual(pinnedDependencies([{ name: 'acorn', version: '8.17.0', checkedVersion: '8.19.2' }, { name: 'zod', version: '4.0.0', checkedVersion: null }]), { acorn: '8.19.2', zod: '4.0.0' });
});

test('a tool whose dependencies could not be read is never picked for the builder, and says so', () => {
  assert.equal(autoPickable({ deps: 'none' }), false);
  assert.equal(autoPickable({ deps: 'partial' }), false);
  assert.equal(autoPickable({ deps: 'direct' }), true);
  assert.match(dependencyNote({ deps: 'none' }), /not been able to read what it needs/);
  assert.match(dependencyNote({ deps: 'direct' }), /only the packages it names itself/);
  assert.equal(dependencyNote({ deps: 'all' }), '');
  assert.match(dependencyNote({}), /not been able/);
});
