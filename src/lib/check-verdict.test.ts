import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadExcludedOrgs } from '../../enforcement/config.ts';
import { buildCheckIndex, verdict } from './check-verdict.ts';

const orgs = loadExcludedOrgs();
const index = buildCheckIndex(
  [
    { ecosystem: 'py', record: { package: 'crewai', depth: 'all', requires: ['pydantic', 'openai'] } },
    { ecosystem: 'js', record: { package: 'tidy', depth: 'all', requires: ['zod'] } },
    { ecosystem: 'js', record: { package: 'shallow', depth: 'direct', requires: ['zod'] } },
    { ecosystem: 'js', record: { package: 'someone/project', depth: 'direct', requires: ['zod'] } },
    { ecosystem: 'py', record: { package: 'workspace', depth: 'partial', requires: [] } },
    { ecosystem: 'py', record: { package: 'twin', depth: 'all', requires: [] } },
    { ecosystem: 'ruby', record: { package: 'twin', depth: 'direct', requires: ['xdk'] } },
  ],
  orgs,
);
const of = (name: string, ecosystem: 'js' | 'py' | 'ruby') => verdict({ name, ecosystem }, orgs, index);

test('a package owned by an excluded company is blocked', () => {
  const v = of('openai', 'py');
  assert.equal(v.kind, 'blocked');
  assert.equal(v.org, 'openai');
});

test('a package that needs one is not clean, and says which package it needs', () => {
  assert.deepEqual(of('crewai', 'py'), { kind: 'requires', org: 'openai', via: 'openai' });
  assert.equal(of('CrewAI', 'py').kind, 'requires', 'PyPI names ignore case');
});

test('clean is only for packages checked all the way down', () => {
  assert.deepEqual(of('tidy', 'js'), { kind: 'clean' });
  assert.deepEqual(of('shallow', 'js'), { kind: 'unchecked', depth: 'direct' });
  assert.deepEqual(of('workspace', 'py'), { kind: 'unchecked', depth: 'none' });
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
  assert.equal(verdict({ name: 'tidy', ecosystem: 'js' }, orgs, null).kind, 'unchecked');
  assert.equal(verdict({ name: 'openai', ecosystem: 'py' }, orgs, null).kind, 'blocked');
});

test('the saved record still has the extra packages Check answers for', () => {
  const saved = JSON.parse(readFileSync('data/catalog-dependencies.json', 'utf8'));
  assert.ok(Object.keys(saved.tools).length > 1000);
  assert.ok(Object.keys(saved.packages ?? {}).length > 0, 'the "packages" section is missing');
  assert.ok(saved.packages['js:@langchain/openai']);
});
