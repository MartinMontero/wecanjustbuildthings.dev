import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadExcludedOrgs } from '../config.ts';
import { checkDependencies, type DependencyRecord, type Lockdowns } from '../dependency-check.ts';
import type { Ecosystem } from '../types.ts';

const orgs = loadExcludedOrgs();
const tool = (slug: string, ecosystem: Ecosystem = 'py') => ({ slug, ecosystem });
const rec = (requires: string[], extra: Partial<DependencyRecord> = {}): DependencyRecord => ({ package: 'x', depth: 'all', requires, ...extra });

test('a tool that requires an excluded package is blocked, however deep it sits', () => {
  const r = checkDependencies([tool('crew')], { crew: rec(['pydantic', 'litellm', 'openai']) }, orgs);
  assert.deepEqual(r.blocked.map((b) => [b.slug, b.requires, b.org_key]), [['crew', 'openai', 'openai']]);
});

// The one exception: Python's `openai` library, with a valid recipe and a test of this exact version.
const locked = (over: { recipes?: string[]; package?: string; version?: string } = {}): Lockdowns => ({
  recipes: new Set(over.recipes ?? ['mem']),
  tests: { mem: { package: over.package ?? 'mem0ai', version: over.version ?? '2.2.1', tested: '2026-12-29', report: 'r.md', evidence: 'e' } },
});
const mem = (requires: string[], extra: Partial<DependencyRecord> = {}) => ({ mem: rec(requires, { package: 'mem0ai', version: '2.2.1', ...extra }) });
const run = (records: Record<string, DependencyRecord>, locks?: Lockdowns, ecosystem: Ecosystem = 'py') => checkDependencies([tool('mem', ecosystem)], records, orgs, new Date(), locks);

test("a tool that needs OpenAI's library passes with a valid recipe and a test of that version", () => {
  const r = run(mem(['httpx', 'openai']), locked());
  assert.deepEqual([r.blocked, r.locked], [[], ['mem']]);
});

test('the exception needs every part, and covers nothing else', () => {
  const stillBlocked: Array<[string, ReturnType<typeof run>]> = [
    ['no lockdown information', run(mem(['openai']))],
    ['no valid recipe', run(mem(['openai']), locked({ recipes: [] }))],
    ['a recipe for another tool', run(mem(['openai']), locked({ recipes: ['other'] }))],
    ['no test on file', run(mem(['openai']), { recipes: new Set(['mem']), tests: {} })],
    ['another version was tested', run(mem(['openai'], { version: '2.2.2' }), locked())],
    ['the version is not known', run(mem(['openai'], { version: undefined }), locked())],
    ['another package was tested', run(mem(['openai']), locked({ package: 'mem0' }))],
    ['only part of the tool was read', run(mem(['openai'], { depth: 'partial' }), locked())],
    ["another of OpenAI's packages", run(mem(['openai', 'openai-agents']), locked())],
    ["another company's package", run(mem(['openai', 'facebook-business']), locked())],
    ['the JavaScript library, which was not tested', run(mem(['openai']), locked(), 'js')],
  ];
  for (const [why, r] of stillBlocked) {
    assert.ok(r.blocked.length > 0, why);
    assert.deepEqual(r.locked, [], why);
  }
  assert.deepEqual(run(mem(['openai', 'openai-agents']), locked()).blocked.map((b) => b.requires), ['openai', 'openai-agents'], 'nothing is waved through in part');
});

test('a tool cannot pick up a test through a built-in name', () => {
  const r = checkDependencies([tool('constructor')], { constructor: rec(['openai'], { version: '1' }) } as never, orgs, new Date(), { recipes: new Set(['constructor']), tests: {} });
  assert.equal(r.blocked.length, 1);
});

test('a clean tool passes', () => {
  const r = checkDependencies([tool('ok')], { ok: rec(['pydantic', 'openai-like-name']) }, orgs);
  assert.deepEqual([r.blocked, r.missing], [[], []]);
});

test('a tool with no record fails instead of passing quietly', () => {
  assert.deepEqual(checkDependencies([tool('new')], {}, orgs).missing, ['new']);
});

test('a tool whose dependencies could not be read is counted, never called clean', () => {
  const r = checkDependencies([tool('odd')], { odd: { package: 'odd', depth: 'none', requires: [], why: 'not in the registry' } }, orgs);
  assert.deepEqual(r.unchecked, ['odd']);
  assert.deepEqual(r.missing, []);
});

test('a record that is old, or has no date, is reported', () => {
  const on = (checked?: string) => checkDependencies([tool('a')], { a: rec([], { checked }) }, orgs, new Date('2027-06-01')).old;
  assert.deepEqual([on('2027-05-01'), on('2026-12-28'), on(undefined)], [[], ['a'], ['a']]);
});
