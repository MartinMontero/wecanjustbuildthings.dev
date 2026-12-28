import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadExcludedOrgs } from '../config.ts';
import { checkDependencies, type DependencyRecord } from '../dependency-check.ts';
import type { Ecosystem } from '../types.ts';

const orgs = loadExcludedOrgs();
const tool = (slug: string, ecosystem: Ecosystem = 'py') => ({ slug, ecosystem });
const rec = (requires: string[], extra: Partial<DependencyRecord> = {}): DependencyRecord => ({ package: 'x', depth: 'all', requires, ...extra });

test('a tool that requires an excluded package is blocked, however deep it sits', () => {
  const r = checkDependencies([tool('crew')], { crew: rec(['pydantic', 'litellm', 'openai']) }, orgs);
  assert.deepEqual(r.blocked.map((b) => [b.slug, b.requires, b.org_key]), [['crew', 'openai', 'openai']]);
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
