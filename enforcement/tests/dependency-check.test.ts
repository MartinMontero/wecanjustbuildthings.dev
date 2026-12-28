import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadExcludedOrgs } from '../config.ts';
import { checkDependencies, type DependencyRecord } from '../dependency-check.ts';
import type { Ecosystem } from '../types.ts';

const orgs = loadExcludedOrgs();
const tool = (slug: string, ecosystem: Ecosystem = 'py') => ({ slug, ecosystem });
const rec = (requires: string[], extra: Partial<DependencyRecord> = {}): DependencyRecord => ({ package: 'x', depth: 'all', requires, ...extra });

test('a tool that requires an excluded package is blocked, however deep it sits', () => {
  const r = checkDependencies([tool('crew')], { crew: rec(['pydantic', 'litellm', 'openai']) }, [], orgs);
  assert.deepEqual(r.blocked.map((b) => [b.slug, b.requires, b.org_key]), [['crew', 'openai', 'openai']]);
});

test('a clean tool passes', () => {
  const r = checkDependencies([tool('ok')], { ok: rec(['pydantic', 'openai-like-name']) }, [], orgs);
  assert.deepEqual([r.blocked, r.missing, r.review], [[], [], []]);
});

test('a tool with no record fails instead of passing quietly', () => {
  assert.deepEqual(checkDependencies([tool('new')], {}, [], orgs).missing, ['new']);
});

test('a tool whose dependencies could not be read is counted, never called clean', () => {
  const r = checkDependencies([tool('odd')], { odd: { package: 'odd', depth: 'none', requires: [], why: 'not in the registry' } }, [], orgs);
  assert.deepEqual(r.unchecked, ['odd']);
  assert.deepEqual(r.missing, []);
});

test('a tool waiting for a decision is reported, not blocked', () => {
  const r = checkDependencies([tool('wait')], { wait: rec(['openai']) }, ['wait'], orgs);
  assert.deepEqual(r.blocked, []);
  assert.deepEqual(r.review.map((b) => b.slug), ['wait']);
});

test('a review entry that no longer matches anything is reported as out of date', () => {
  assert.deepEqual(checkDependencies([tool('fine')], { fine: rec([]) }, ['fine', 'gone'], orgs).staleReview, ['fine', 'gone']);
});
