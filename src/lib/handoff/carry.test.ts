import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseHandoff, type Handoff } from './schema.ts';
import { reconcile, type CatalogItem } from './reconcile.ts';
import { carryPlan } from './carry.ts';
import { uniqueNames } from '../studio-stack.ts';

const brief = (file: string): Handoff => {
  const r = parseHandoff(readFileSync(fileURLToPath(new URL(`../../../spec/handoff/fixtures/${file}`, import.meta.url)), 'utf8'));
  assert.ok(r.ok, `${file} must parse`);
  return r.handoff;
};
// A made-up catalog and policy that give the sampler brief one piece of every status.
const CATALOG: CatalogItem[] = [
  { name: 'eligible-tool', url: '/catalog/eligible-tool/', kind: 'tool', repo: 'https://github.com/example-org/eligible-tool', verification: 'verified', advisory: null },
  { name: 'advisory-pkg', url: '/catalog/advisory-tool/', kind: 'tool', repo: 'https://github.com/example-org/advisory-tool', verification: 'verified', advisory: 'meta' },
  { name: 'review-pkg', url: '/catalog/review-tool/', kind: 'tool', registry: 'https://www.npmjs.com/package/review-tool', verification: 'under_review', advisory: null },
  { name: 'blocked-tool', url: '/catalog/blocked-tool/', kind: 'tool', repo: 'https://github.com/example-org/blocked-tool', verification: 'blocked', blockedReason: 'Example.' },
  { name: 'closed-tool', url: '/catalog/closed-tool/', kind: 'tool', homepage: 'https://github.com/example-org/closed-tool', verification: 'verified', advisory: null },
];
const POLICY = {
  orgs: [{
    key: 'excluded-example', display_name: 'Excluded Example', llm_provider: true, github_orgs: ['excluded-example-org'],
    npm_scopes: [], npm_packages: [], pypi_maintainers: [], pypi_packages: [], crates_publishers: [], crates_packages: [], hex_publishers: [], hex_packages: [],
    rubygems_authors: [], rubygems_packages: [], maven_groups: [], pub_publishers: [], pub_packages: [], go_module_prefixes: [],
  }],
};
const carry = (h: Handoff, ack: string[] = [], over: { catalog?: CatalogItem[] | null; policy?: typeof POLICY | null } = {}) =>
  carryPlan(h, reconcile({ handoff: h, catalog: CATALOG, policy: POLICY, acknowledged: new Set(ack), ...over }));

test('only eligible or acknowledged catalog tools carry, under their catalog names', () => {
  const h = brief('valid-mixed-statuses.json');
  assert.deepEqual(carry(h).tools, ['eligible-tool']);
  assert.deepEqual(carry(h, ['review-tool']).tools, ['eligible-tool', 'review-pkg']);
  assert.deepEqual(carry(h, ['review-tool', 'advisory-tool']).tools.sort(), ['advisory-pkg', 'eligible-tool', 'review-pkg']);
  // Ticking everything still lets in nothing the policy blocks, the catalog lacks, or the builder's rules refuse.
  const all = carry(h, h.pieces.map((p) => p.source_id));
  assert.deepEqual(all.tools.sort(), ['advisory-pkg', 'eligible-tool', 'review-pkg']);
  assert.deepEqual(all.leftOut.map((l) => l.status).sort(), ['blocked', 'blocked', 'rule_conflict', 'unmatched_dependency']);
});

test('everything meant to be built on that did not carry is listed, most serious first; reading is not', () => {
  const left = carry(brief('valid-mixed-statuses.json')).leftOut;
  assert.equal(left[0]!.status, 'blocked');
  for (const t of ['Blocked tool', 'Tool from an excluded owner', 'Tool nobody has checked', 'Closed tool', 'Advisory tool', 'Under review tool'])
    assert.ok(left.some((l) => l.title === t), `${t} is listed`);
  assert.ok(!left.some((l) => l.title === 'A guide worth reading'));
});

test('no tools carry when the policy or the catalog did not load, but the words do', () => {
  const h = brief('valid-mixed-statuses.json');
  for (const over of [{ policy: null }, { catalog: null }]) {
    const c = carry(h, ['review-tool', 'advisory-tool'], over);
    assert.deepEqual(c.tools, []);
    assert.equal(c.leftOut.length, 7);
    // "Not in the catalog" would be false here: nothing was looked up. A policy block still stands.
    assert.ok(c.leftOut.every((l) => l.status === 'unchecked' || l.status === 'blocked'));
    assert.equal(c.intent.problem, h.project.goal);
  }
});

test('the same catalog tool is carried once', () => {
  const h = brief('valid-mixed-statuses.json');
  h.pieces.push({ ...h.pieces[0]!, source_id: 'again', title: 'Eligible again' });
  assert.deepEqual(carry(h).tools, ['eligible-tool']);
});

test('only the four adopted fields carry words (D10)', () => {
  const h = brief('valid-mixed-statuses.json');
  h.project = { name: 'Name', goal: 'Goal', success_definition: 'Good', human_decision: 'DECIDE-MARK' };
  h.rules.custom = ['RULE-MARK'];
  h.pieces[0]!.notes = 'NOTE-MARK';
  h.source_brief_markdown = 'PLAN-MARK';
  h.reasoning = { why: 'Why', irreducible_need: 'NEED-MARK', open_questions: ['QUESTION-MARK'] };
  const c = carry(h);
  assert.deepEqual(c.intent, { projectName: 'Name', problem: 'Goal', goal: 'Why', success: 'Good' });
  assert.ok(!/-MARK/.test(JSON.stringify(c)));
});

test('missing answers become empty text', () => {
  const c = carry(brief('valid-minimal.json'));
  assert.equal(c.intent.goal, '');
  assert.equal(c.intent.success, '');
});

test('the name is one line, and characters that hide or reorder text are removed', () => {
  const h = brief('valid-minimal.json');
  h.project = { name: ' A\n## B\u202E ', goal: 'x\u2066y\u200Bz\u{E0041}\nsecond\u0007 line' };
  const c = carry(h);
  assert.equal(c.intent.projectName, 'A ## B');
  assert.equal(c.intent.problem, 'xyz\nsecond line');
});

test('no invisible character survives, but joiners that spell words do', () => {
  const h = brief('valid-minimal.json');
  const hidden = [0xad, 0x34f, 0x61c, 0x115f, 0x180e, 0x200b, 0x200c, 0x200d, 0x200e, 0x200f, 0x2028, 0x2061, 0x2064, 0x206a, 0x2800, 0x3164, 0xfe00, 0xfe0f, 0xffa0, 0xfff9, 0xe0041, 0xe0100];
  h.project = { ...h.project, goal: hidden.map((c) => `a${String.fromCodePoint(c)}b`).join('') };
  assert.equal(carry(h).intent.problem, 'ab'.repeat(hidden.length));
  // Persian "I want" needs a zero-width non-joiner between its letters. One, not a run of them.
  const word = '\u0645\u06CC\u200C\u062E\u0648\u0627\u0647\u0645';
  h.project = { ...h.project, goal: word };
  assert.equal(carry(h).intent.problem, word);
  h.project = { ...h.project, goal: word.replace('\u200C', '\u200C\u200D\u200C') };
  assert.equal(carry(h).intent.problem, word.replace('\u200C', ''));
});

test('a tool that shares its name with another carries under its own name', () => {
  const h = brief('valid-mixed-statuses.json');
  const py = { ...CATALOG[0]!, name: 'same', ecosystem: 'py' };
  const dart = { ...CATALOG[2]!, name: 'same', ecosystem: 'dart' };
  const catalog = [py, dart, CATALOG[1]!, CATALOG[3]!, CATALOG[4]!];
  const names = uniqueNames(catalog);
  const at = (ack: string[]) => carryPlan(h, reconcile({ handoff: h, catalog, policy: POLICY, acknowledged: new Set(ack) }), names).tools;
  assert.deepEqual(at([]), ['same']);
  assert.deepEqual(at(['review-tool']), ['same', 'same (dart)']);
});
