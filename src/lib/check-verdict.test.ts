import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadExcludedOrgs } from '../../enforcement/config.ts';
import { buildCheckIndex, verdict, worstFirst } from './check-verdict.ts';

const orgs = loadExcludedOrgs();
const checked = '2026-12-28';
const today = new Date('2027-01-10');
const index = buildCheckIndex(
  [
    { ecosystem: 'py', record: { package: 'crewai', version: '1.4.0', checked, depth: 'all', requires: ['pydantic', 'openai'] } },
    { ecosystem: 'js', record: { package: 'tidy', version: '1.4.0', checked, depth: 'all', requires: ['zod'] } },
    { ecosystem: 'js', record: { package: 'shallow', version: '1.4.0', checked, depth: 'direct', requires: ['zod'] } },
    { ecosystem: 'js', record: { package: 'someone/project', version: '1.4.0', checked, depth: 'direct', requires: ['zod'] } },
    { ecosystem: 'py', record: { package: 'workspace', version: '1.4.0', checked, depth: 'partial', requires: [] } },
    { ecosystem: 'py', record: { package: 'twin', version: '1.4.0', checked, depth: 'all', requires: [] } },
    { ecosystem: 'ruby', record: { package: 'twin', version: '1.4.0', checked, depth: 'direct', requires: ['xdk'] } },
  ],
  orgs,
);
const of = (name: string, ecosystem: 'js' | 'py' | 'ruby') => verdict({ name, ecosystem }, orgs, index, today);

test('a package owned by an excluded company is blocked', () => {
  const v = of('openai', 'py');
  assert.equal(v.kind, 'blocked');
  assert.equal(v.org, 'openai');
});

test('a package that needs one is not clean, and says which package it needs', () => {
  assert.deepEqual(of('crewai', 'py'), { kind: 'requires', org: 'openai', via: 'openai', at: '1.4.0' });
  assert.equal(of('CrewAI', 'py').kind, 'requires', 'PyPI names ignore case');
});

test('a package with a tested lockdown recipe still counts as a problem, and points to the recipe', () => {
  const record = { package: 'mem0ai', version: '2.2.1', checked, depth: 'all' as const, requires: ['openai'] };
  const locked = buildCheckIndex([{ ecosystem: 'py', record, recipe: '/recipes/mem0-provider-lockdown/' }], orgs);
  assert.deepEqual(verdict({ name: 'mem0ai', ecosystem: 'py' }, orgs, locked, today), { kind: 'requires', org: 'openai', via: 'openai', at: '2.2.1', recipe: '/recipes/mem0-provider-lockdown/' });
  const other = verdict({ name: 'mem0ai', ecosystem: 'py', version: '==2.3.0' }, orgs, locked, today);
  assert.equal(other.kind, 'unchecked');
  assert.equal('recipe' in other, false, 'the test does not cover another version');
});

test('clean is only for packages checked all the way down', () => {
  assert.deepEqual(of('tidy', 'js'), { kind: 'clean', at: '1.4.0' });
  assert.deepEqual(of('shallow', 'js'), { kind: 'unchecked', depth: 'direct', at: '1.4.0' });
  assert.deepEqual(of('workspace', 'py'), { kind: 'unchecked', depth: 'none', at: '1.4.0' });
});

test('a package we know nothing about is not called clean', () => {
  assert.deepEqual(of('made-up-name', 'js'), { kind: 'unchecked', depth: 'none' });
  assert.deepEqual(of('constructor', 'js'), { kind: 'unchecked', depth: 'none' });
});

test('the same name in two languages gets two answers', () => {
  assert.equal(of('twin', 'py').kind, 'clean');
  assert.equal(of('twin', 'ruby').kind, 'requires');
});

test('when the index did not load, nothing is called clean but blocked names still are', () => {
  assert.equal(verdict({ name: 'tidy', ecosystem: 'js' }, orgs, null, today).kind, 'unchecked');
  assert.equal(verdict({ name: 'openai', ecosystem: 'py' }, orgs, null, today).kind, 'blocked');
});

test('a package first made by a blocked company says so, whatever the rest of the answer', () => {
  const rec = (name: string, depth: 'all' | 'direct') => ({ package: name, version: '1.4.0', checked, depth, requires: [] });
  const made = buildCheckIndex([
    { ecosystem: 'js', record: rec('react', 'all'), origin: 'meta' },
    { ecosystem: 'js', record: rec('lexical', 'direct'), origin: 'meta' },
  ], orgs);
  assert.deepEqual(verdict({ name: 'react', ecosystem: 'js' }, orgs, made, today), { kind: 'clean', at: '1.4.0', madeBy: 'meta' });
  assert.deepEqual(verdict({ name: 'lexical', ecosystem: 'js' }, orgs, made, today), { kind: 'unchecked', depth: 'direct', at: '1.4.0', madeBy: 'meta' });
});

test('problems come first, and equal answers keep the order they were pasted in', () => {
  const rows = [{ n: 'a', k: 'clean' }, { n: 'b', k: 'unchecked' }, { n: 'c', k: 'requires' }, { n: 'd', k: 'blocked' }, { n: 'e', k: 'unchecked' }] as const;
  assert.equal(worstFirst(rows, (r) => r.k).map((r) => r.n).join(''), 'dcbea');
});

test('the saved record still has the extra packages Check answers for', () => {
  const saved = JSON.parse(readFileSync('data/catalog-dependencies.json', 'utf8'));
  assert.ok(Object.keys(saved.tools).length > 1000);
  assert.ok(Object.keys(saved.packages ?? {}).length > 0, 'the "packages" section is missing');
  assert.ok(saved.packages['js:@langchain/openai']);
});

test('an answer about one version is not given for another', () => {
  const at = (name: string, ecosystem: 'js' | 'py', version: string) => verdict({ name, ecosystem, version }, orgs, index, today);
  assert.equal(at('tidy', 'js', '1.4.0').kind, 'clean');
  assert.equal(at('tidy', 'js', '^1.0.0').kind, 'clean');
  assert.deepEqual(at('tidy', 'js', '0.0.100'), { kind: 'unchecked', depth: 'version', at: '1.4.0' });
  assert.deepEqual(at('crewai', 'py', '==0.1.0'), { kind: 'unchecked', depth: 'version', at: '1.4.0', org: 'openai', via: 'openai' });
  assert.equal(at('openai', 'py', '==0.1.0').kind, 'blocked', 'a blocked name is blocked at every version');
});

test('"clean" runs out after 90 days, and a record with no date never earns it', () => {
  const on = (day: string) => verdict({ name: 'tidy', ecosystem: 'js' }, orgs, index, new Date(day));
  assert.equal(on('2027-03-28').kind, 'clean');
  assert.deepEqual(on('2027-03-29'), { kind: 'unchecked', depth: 'old', at: '1.4.0' });
  const undated = buildCheckIndex([{ ecosystem: 'js', record: { package: 'tidy', version: '1.4.0', depth: 'all', requires: [] } }], orgs);
  assert.equal(verdict({ name: 'tidy', ecosystem: 'js' }, orgs, undated, today).kind, 'unchecked');
  assert.equal(verdict({ name: 'crewai', ecosystem: 'py' }, orgs, index, new Date('2028-01-01')).kind, 'requires', 'a known problem stays a problem');
});

test('packages of tools we removed keep the answer that got them removed', () => {
  const { packages } = JSON.parse(readFileSync('data/catalog-dependencies.json', 'utf8'));
  for (const key of ['py:agentverse', 'py:chatdev', 'py:crewai', 'py:graphiti-core', 'py:guardrails-ai', 'js:agenticsjs', 'go:github.com/mudler/LocalAI', 'go:github.com/github/gh-aw']) {
    const ecosystem = key.slice(0, key.indexOf(':')) as 'py' | 'js' | 'go';
    const made = buildCheckIndex([{ ecosystem, record: packages[key] }], orgs);
    assert.equal(verdict({ name: key.slice(key.indexOf(':') + 1), ecosystem }, orgs, made, today).kind, 'requires', key);
  }
});

test('every saved record says when it was read', () => {
  const saved = JSON.parse(readFileSync('data/catalog-dependencies.json', 'utf8'));
  const undated = Object.entries({ ...saved.tools, ...saved.packages }).filter(([, r]) => !/^\d{4}-\d\d-\d\d$/.test((r as { checked?: string }).checked ?? ''));
  assert.deepEqual(undated.map(([k]) => k), []);
});
