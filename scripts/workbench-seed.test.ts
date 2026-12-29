import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadExcludedOrgs } from '../enforcement/config.ts';
import { matchDependency, matchGitHubOwner } from '../enforcement/matcher.ts';
import type { Ecosystem } from '../enforcement/types.ts';
import { loadRows } from './build-catalog.ts';
import { isRemoved } from './lib/removed.ts';

interface Row { name: string; ecosystem: Ecosystem; source_url: string; what_it_does: string }
const seed = (): Row[] => JSON.parse(readFileSync('data/workbench-seed.json', 'utf8')) as Row[];
const orgs = loadExcludedOrgs();

test("a full rebuild keeps the tools added for the Workbench's starting points", () => {
  const rows = loadRows();
  for (const s of seed()) assert.ok(rows.some((r) => r.name === s.name && r.source_url === s.source_url), s.name);
});

test('each has a plain repository address, which is what a plan is matched on', () => {
  for (const s of seed()) assert.match(s.source_url, /^https:\/\/github\.com\/[^/]+\/[^/]+$/, s.name);
});

test('none is excluded or was taken out on purpose', () => {
  for (const s of seed()) {
    assert.equal(isRemoved(s), false, s.name);
    assert.equal(matchGitHubOwner(new URL(s.source_url).pathname.split('/')[1]!, orgs), null, s.name);
    assert.equal(matchDependency({ name: s.name, ecosystem: s.ecosystem, source_file: 'seed' }, orgs).length, 0, s.name);
  }
});
