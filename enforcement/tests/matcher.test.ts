import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadExcludedOrgs } from '../config.ts';
import { matchDependency, isExcluded, matchGitHubOwner } from '../matcher.ts';
import type { Ecosystem } from '../types.ts';

const orgs = loadExcludedOrgs();
const ref = (name: string, ecosystem: Ecosystem) => ({ name, ecosystem, source_file: 'test' });

test('matcher flags excluded packages per ecosystem', () => {
  const cases: Array<[string, Ecosystem, string]> = [
    ['openai', 'js', 'openai'],
    ['@openai/agents', 'js', 'openai'],
    ['openai', 'py', 'openai'],
    ['OpenAI', 'py', 'openai'], // PyPI normalization is case-insensitive
    ['async-openai', 'rust', 'openai'],
    ['github.com/openai/openai-go', 'go', 'openai'],
    ['ruby-openai', 'ruby', 'openai'],
    ['openai_ex', 'elixir', 'openai'],
    ['dart_openai', 'dart', 'openai'],
    ['com.openai:openai-java', 'kotlin', 'openai'],
    ['grok-sdk', 'js', 'xai'],
    ['github.com/xai-org/grok', 'go', 'xai'],
    ['facebook-nodejs-business-sdk', 'js', 'meta'],
    ['com.facebook.react:react-native', 'kotlin', 'meta'],
  ];
  for (const [name, ecosystem, expectedOrg] of cases) {
    const matches = matchDependency(ref(name, ecosystem), orgs);
    assert.ok(matches.length > 0, `${name} (${ecosystem}) should match`);
    assert.equal(matches[0]!.org_key, expectedOrg, `${name} should map to ${expectedOrg}`);
  }
});

test('matcher does not flag clean packages', () => {
  const clean: Array<[string, Ecosystem]> = [
    ['zod', 'js'],
    ['@atcute/client', 'js'],
    ['@atproto/api', 'js'],
    ['anthropic', 'py'],
    ['serde', 'rust'],
    ['github.com/bluesky-social/indigo', 'go'],
    ['phoenix', 'elixir'],
    ['com.squareup.okhttp3:okhttp', 'kotlin'],
  ];
  for (const [name, ecosystem] of clean) {
    assert.equal(isExcluded(ref(name, ecosystem), orgs), false, `${name} (${ecosystem}) should be clean`);
  }
});

test('npm scope match is distinct from unrelated scopes', () => {
  assert.equal(isExcluded(ref('@atproto/api', 'js'), orgs), false);
  assert.equal(isExcluded(ref('@openai/whatever', 'js'), orgs), true);
});

test('matchGitHubOwner screens excluded repo owners (used for the agentic list)', () => {
  assert.equal(matchGitHubOwner('openai', orgs)?.org_key, 'openai');
  assert.equal(matchGitHubOwner('OpenAI', orgs)?.org_key, 'openai'); // case-insensitive
  assert.equal(matchGitHubOwner('facebookresearch', orgs)?.org_key, 'meta');
  assert.equal(matchGitHubOwner('xai-org', orgs)?.org_key, 'xai');
  assert.equal(matchGitHubOwner('langchain-ai', orgs), null);
  assert.equal(matchGitHubOwner('microsoft', orgs), null); // not excluded
});

test('Meta is caught under every GitHub name it publishes from', () => {
  // Meta renamed its main GitHub account from `facebook` to `meta`. Old links
  // still use the first name and new ones the second, so both must match.
  for (const owner of ['facebook', 'meta', 'Meta', 'meta-llama', 'meta-quest', 'meta-pytorch', 'oculus-samples', 'facebookexperimental']) {
    assert.equal(matchGitHubOwner(owner, orgs)?.org_key, 'meta', owner);
  }
  assert.equal(isExcluded(ref('github.com/meta/ent', 'go'), orgs), true);
  // Names that only look alike stay clean.
  for (const owner of ['metabase', 'metamask', 'react', 'pytorch']) assert.equal(matchGitHubOwner(owner, orgs), null, owner);
  assert.equal(isExcluded(ref('github.com/metabase/x', 'go'), orgs), false);
});

test('Mapillary is caught as part of Meta', () => {
  assert.equal(matchGitHubOwner('mapillary', orgs)?.org_key, 'meta');
  assert.equal(isExcluded(ref('mapillary-js', 'js'), orgs), true);
});

test('X (formerly Twitter) is caught by its accounts and packages', () => {
  for (const owner of ['twitter', 'twitterdev', 'xdevplatform']) assert.equal(matchGitHubOwner(owner, orgs)?.org_key, 'xai', owner);
  const cases: Array<[string, Ecosystem]> = [
    ['@xdevplatform/xdk', 'js'], ['twitter-api-typescript-sdk', 'js'], ['xdk', 'py'], ['twitter-ads', 'py'],
    ['xdk', 'ruby'], ['twitter-text', 'ruby'], ['com.x:xdk', 'kotlin'], ['com.twitter:twitter-text', 'kotlin'], ['github.com/twitter/x', 'go'],
  ];
  for (const [name, eco] of cases) assert.equal(matchDependency(ref(name, eco), orgs)[0]?.org_key, 'xai', name);
  // One-letter names must not catch strangers.
  for (const [name, eco] of [['com.xebia:tool', 'kotlin'], ['x', 'js'], ['@x/y', 'js']] as Array<[string, Ecosystem]>) {
    assert.equal(isExcluded(ref(name, eco), orgs), false, name);
  }
});

test('Oracle is caught by its accounts, its packages and its cloud', () => {
  for (const owner of ['oracle', 'oracle-samples', 'oracle-quickstart']) assert.equal(matchGitHubOwner(owner, orgs)?.org_key, 'oracle', owner);
  const cases: Array<[string, Ecosystem]> = [
    ['oci-sdk', 'js'], ['oci-common', 'js'], ['oracledb', 'js'], ['oci', 'py'], ['oracledb', 'py'], ['oracle-ads', 'py'],
    ['com.oracle.oci.sdk:oci-java-sdk', 'kotlin'], ['github.com/oracle/oci-go-sdk', 'go'],
  ];
  for (const [name, eco] of cases) assert.equal(matchDependency(ref(name, eco), orgs)[0]?.org_key, 'oracle', name);
  // Other people's MySQL drivers talk to the builder's own database, not to Oracle.
  for (const [name, eco] of [['mysql', 'js'], ['mysql2', 'js'], ['com.oracles:tool', 'kotlin'], ['oracle', 'js']] as Array<[string, Ecosystem]>) {
    assert.equal(isExcluded(ref(name, eco), orgs), false, name);
  }
});

test('a Go module is caught for every GitHub account on the list', () => {
  for (const org of orgs) {
    for (const owner of org.github_orgs) {
      for (const name of [`github.com/${owner}`, `github.com/${owner}/x`, `github.com/${owner}/x/v2/pkg`]) {
        assert.equal(isExcluded(ref(name, 'go'), orgs), true, name);
      }
      assert.equal(isExcluded(ref(`github.com/${owner}-fans/x`, 'go'), orgs), false, `${owner}-fans`);
    }
  }
  assert.equal(isExcluded(ref('github.com/meta-pytorch/monarch-kubernetes', 'go'), orgs), true);
});

test("Meta's old facebookgo account is caught, which GitHub now forwards to facebookarchive", () => {
  assert.equal(matchDependency(ref('github.com/facebookgo/clock', 'go'), orgs)[0]?.org_key, 'meta');
  assert.equal(matchGitHubOwner('facebookgo', orgs)?.org_key, 'meta');
});

test('matching is case-insensitive (registries treat names case-insensitively)', () => {
  // Exact-match ecosystems must not be bypassable by capitalization.
  assert.equal(isExcluded(ref('OpenAI', 'js'), orgs), true);
  assert.equal(isExcluded(ref('@OpenAI/agents', 'js'), orgs), true);
  assert.equal(isExcluded(ref('Ruby-OpenAI', 'ruby'), orgs), true);
  assert.equal(isExcluded(ref('GitHub.com/OpenAI/openai-go', 'go'), orgs), true);
  // crates canonicalizes - and _ AND case:
  assert.equal(isExcluded(ref('Async_OpenAI', 'rust'), orgs), true);
});

test('every tool listed for needing a blocked package names a package the policy blocks', () => {
  const listed = orgs.flatMap((o) => (o.dependent_repos ?? []).map((d) => ({ org: o.key, ...d })));
  assert.ok(listed.some((d) => d.repo === 'bilawalsidhu/gods-eye-view'));
  for (const d of listed) {
    assert.match(d.repo, /^[^/\s]+\/[^/\s]+$/, d.repo);
    assert.ok(orgs.find((o) => o.key === d.org)!.npm_packages.includes(d.needs), `${d.repo}: ${d.needs}`);
  }
});
