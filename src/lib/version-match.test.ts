import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fits } from './version-match.ts';

test('no version, or "any version", fits whatever was checked', () => {
  for (const spec of [undefined, '', '*', 'latest', 'x']) assert.equal(fits(spec, '1.4.0'), true, String(spec));
  assert.equal(fits(undefined, undefined), true);
});

test('an exact version fits only itself', () => {
  for (const spec of ['1.4.0', 'v1.4.0', '=1.4.0', '==1.4.0']) assert.equal(fits(spec, '1.4.0'), true, spec);
  assert.equal(fits('0.0.100', '1.4.0'), false);
  assert.equal(fits('1.4.0', 'v1.4.0'), true);
  assert.equal(fits('1.4.0', undefined), false);
});

test('ranges fit when the checked version is inside them', () => {
  const yes = ['^1.2.0', '~1.4', '>=1', '>=1.0,<2', '>= 1.0 < 2', '1.x', '1', '==1.*', '~=1.2', '^0.9 || ^1.0'];
  const no = ['^0.0.100', '^1.5.0', '~1.3.0', '<1.4', '>=1.0,<1.4', '2.x', '!=1.4.0', '~=1.3.0', '^0.9 || ^2.0'];
  for (const s of yes) assert.equal(fits(s, '1.4.0'), true, s);
  for (const s of no) assert.equal(fits(s, '1.4.0'), false, s);
  assert.equal(fits('^0.2.3', '0.3.0'), false, 'below 1.0 a caret holds the second number');
  assert.equal(fits('^0.2.3', '0.2.9'), true);
});

test('anything it cannot read does not fit', () => {
  for (const s of ['workspace:*', 'file:../x', 'git+https://github.com/a/b', 'github:a/b', '1.0.0 - 2.0.0', 'next']) assert.equal(fits(s, '1.4.0'), false, s);
});

test('a test release fits only when named exactly', () => {
  assert.equal(fits('2.0.0-beta.1', '2.0.0-beta.1'), true);
  assert.equal(fits('^2.0.0-beta.1', '2.0.0-beta.2'), false);
  assert.equal(fits('2.0.0', '2.0.0-beta.1'), false);
});
