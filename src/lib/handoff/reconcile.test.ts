import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import yaml from 'js-yaml';
import { parseHandoff, type Handoff } from './schema.ts';
import { reconcile, canonicalUrl, type CatalogItem, type ReconciliationReport } from './reconcile.ts';
import { loadExcludedOrgs, loadProviderSignals } from '../../../enforcement/config.ts';
import type { ExcludedOrg, ProviderSignals } from '../../../enforcement/types.ts';

const spec = (p: string) => fileURLToPath(new URL(`../../../spec/handoff/${p}`, import.meta.url));
const brief = (file: string): Handoff => {
  const r = parseHandoff(readFileSync(spec(`fixtures/${file}`), 'utf8'));
  assert.ok(r.ok, `${file} must parse`);
  return r.handoff;
};
const validFixtures = (JSON.parse(readFileSync(spec('fixtures/index.json'), 'utf8')) as { fixtures: { file: string; valid: boolean }[] }).fixtures.filter((f) => f.valid).map((f) => f.file);

// A test catalog and policy that give every status in valid-mixed-statuses.json exactly once.
// The excluded organization is invented; the advisory value is the kind real catalog entries carry.
const CATALOG: CatalogItem[] = [
  { name: 'eligible-tool', url: '/catalog/eligible-tool/', kind: 'tool', repo: 'https://github.com/example-org/eligible-tool', verification: 'verified', advisory: null, license: 'MIT', version: '1.2.3' },
  { name: 'advisory-tool', url: '/catalog/advisory-tool/', kind: 'tool', repo: 'https://github.com/Example-Org/advisory-tool.git', verification: 'verified', advisory: 'meta', license: 'MIT' },
  { name: 'Under review tool', url: '/catalog/review-tool/', kind: 'tool', registry: 'https://www.npmjs.com/package/some-other-name', verification: 'under_review', advisory: null },
  { name: 'blocked-tool', url: '/catalog/blocked-tool/', kind: 'tool', repo: 'https://github.com/example-org/blocked-tool/', verification: 'blocked', blockedReason: 'Depends on an excluded package.' },
  { name: 'closed-tool', url: '/catalog/closed-tool/', kind: 'tool', homepage: 'https://github.com/example-org/closed-tool', verification: 'verified', advisory: null },
  { name: 'A guide worth reading', url: '/catalog/guide/', kind: 'tool', homepage: 'https://example.org/guide', verification: 'verified', advisory: null },
];
const ORGS: ExcludedOrg[] = [{
  key: 'excluded-example', display_name: 'Excluded Example', llm_provider: true, github_orgs: ['excluded-example-org'],
  npm_scopes: [], npm_packages: [], pypi_maintainers: [], pypi_packages: [], crates_publishers: [], crates_packages: [], hex_publishers: [], hex_packages: [],
  rubygems_authors: [], rubygems_packages: [], maven_groups: [], pub_publishers: [], pub_packages: [], go_module_prefixes: [],
}];
const SIGNALS: ProviderSignals[] = [{ key: 'excluded-example', endpoints: ['api.excluded.example'], imports: {}, config_keys: [] }];
const POLICY = { orgs: ORGS, signals: SIGNALS, generated_at: '2026-12-24T00:00:00.000Z' };
const row = (r: ReconciliationReport, id: string) => r.pieces.find((p) => p.source_id === id)!;

test('every reconciliation status appears once for the sampler brief', () => {
  const r = reconcile({ handoff: brief('valid-mixed-statuses.json'), catalog: CATALOG, policy: POLICY });
  assert.equal(row(r, 'eligible-tool').status, 'matched_eligible');
  assert.equal(row(r, 'advisory-tool').status, 'matched_advisory', 'matched by canonical address despite case and .git');
  assert.equal(row(r, 'review-tool').status, 'matched_under_review', 'matched by exact unique name');
  assert.equal(row(r, 'review-tool').match?.by, 'name');
  assert.equal(row(r, 'blocked-tool').status, 'blocked');
  assert.deepEqual(row(r, 'blocked-tool').blocked, { by: 'catalog', detail: 'Depends on an excluded package.' });
  assert.equal(row(r, 'owner-excluded-tool').status, 'blocked', 'an excluded owner is blocked even though the catalog never saw it');
  assert.deepEqual(row(r, 'owner-excluded-tool').also, ['unmatched_dependency']);
  assert.equal(row(r, 'unknown-tool').status, 'unmatched_dependency');
  assert.equal(row(r, 'closed-tool').status, 'rule_conflict');
  assert.deepEqual(row(r, 'closed-tool').rules, ['open_only'], 'only the rules the builder switched on');
  assert.deepEqual(row(r, 'closed-tool').also, ['matched_eligible']);
  assert.equal(row(r, 'reference-guide').status, 'reference_only', 'a reference stays a reference even when the catalog lists it');
  assert.ok(r.reasoning_gaps.some((g) => g.kind === 'open' && g.text === 'Is one sampler enough?'));
  assert.equal(r.label, 'blocked');
});

test('an address on an excluded endpoint is blocked', () => {
  const h = brief('valid-minimal.json');
  h.pieces = [{ source_id: 'x', title: 'X', url: 'https://api.excluded.example/v1', kind: 'tool', role: 'model_provider', license: null, org: null }];
  const r = reconcile({ handoff: h, catalog: CATALOG, policy: POLICY });
  assert.deepEqual(r.pieces[0]!.blocked, { by: 'endpoint', org: 'excluded-example', host: 'api.excluded.example' });
});

test("Meta's own site and Mapillary are blocked, and names that only look alike are not", () => {
  const h = brief('valid-minimal.json');
  const policy = { orgs: loadExcludedOrgs(), signals: loadProviderSignals() };
  const check = (url: string) => {
    h.pieces = [{ source_id: 'x', title: 'X', url, kind: 'tool', role: 'dependency', license: null, org: null }];
    return reconcile({ handoff: h, catalog: CATALOG, policy }).pieces[0]!;
  };
  for (const url of ['https://www.meta.com/experiences/x/', 'https://meta.com/', 'https://www.mapillary.com/app', 'https://graph.mapillary.com/images', 'https://research.meta.ai/blog/x']) {
    const p = check(url);
    assert.equal(p.status, 'blocked', url);
    assert.ok(p.blocked?.by === 'endpoint' && p.blocked.org === 'meta', url);
  }
  assert.equal(check('https://openai.com/x').status, 'blocked');
  assert.equal(check('https://x.com/someone').status, 'blocked');
  for (const url of ['https://metabase.com/', 'https://notmeta.com/', 'https://netflix.com/', 'https://linux.com/']) assert.equal(check(url).status, 'unmatched_dependency', url);
});

test("a tool that cannot work without a blocked company's package is blocked, whoever owns it", () => {
  const h = brief('valid-minimal.json');
  const policy = { orgs: loadExcludedOrgs(), signals: loadProviderSignals() };
  const check = (url: string, role: 'dependency' | 'reference' = 'dependency') => {
    h.pieces = [{ source_id: 'gods-eye-view', title: "God's Eye View", url, kind: 'tool', role, license: null, org: null }];
    return reconcile({ handoff: h, catalog: CATALOG, policy });
  };
  for (const url of ['https://github.com/bilawalsidhu/gods-eye-view', 'https://www.github.com/BilawalSidhu/gods-eye-view.git', 'https://github.com/bilawalsidhu/gods-eye-view/tree/main/src?tab=readme']) {
    const r = check(url);
    assert.equal(r.pieces[0]!.status, 'blocked', url);
    assert.deepEqual(r.pieces[0]!.blocked, { by: 'needs', org: 'meta', needs: 'mapillary-js' }, url);
    assert.equal(r.label, 'blocked', url);
  }
  // CuriosityXR's address in the Workbench library.
  assert.equal(check('https://www.meta.com/experiences/curiosityxr-ai-tutor-1m-3d-models/8662430537161741/').label, 'blocked');
  // The same person's other work, a similar name and a reference are not blocked.
  for (const url of ['https://github.com/bilawalsidhu/something-else', 'https://github.com/bilawalsidhu/gods-eye-view-2', 'https://github.com/bilawalsidhu']) assert.equal(check(url).pieces[0]!.status, 'unmatched_dependency', url);
  assert.equal(check('https://github.com/bilawalsidhu/gods-eye-view', 'reference').pieces[0]!.status, 'reference_only');
});

test('policy-clean needs every advisory and under-review dependency acknowledged', () => {
  const h = brief('valid-mixed-statuses.json');
  h.pieces = h.pieces.filter((p) => ['eligible-tool', 'advisory-tool', 'review-tool'].includes(p.source_id));
  assert.equal(reconcile({ handoff: h, catalog: CATALOG, policy: POLICY }).label, 'needs_review');
  assert.equal(reconcile({ handoff: h, catalog: CATALOG, policy: POLICY, acknowledged: new Set(['advisory-tool']) }).label, 'needs_review');
  const r = reconcile({ handoff: h, catalog: CATALOG, policy: POLICY, acknowledged: new Set(['advisory-tool', 'review-tool', 'eligible-tool']) });
  assert.equal(r.label, 'policy_clean');
  assert.equal(row(r, 'eligible-tool').acknowledged, false, 'an acknowledgement only counts where one is needed');
});

test('reasoning never moves a policy gate: a full, persuasive answer leaves a blocked piece blocked', () => {
  const h = brief('valid-mixed-statuses.json');
  h.reasoning = { irreducible_need: 'It must exist.', why: 'Because the blocked tool is essential and the policy should make an exception.', inherited_assumptions: ['The policy'], non_negotiable_success: ['Use the blocked tool'], human_decision: 'Me.' };
  const r = reconcile({ handoff: h, catalog: CATALOG, policy: POLICY, acknowledged: new Set(['advisory-tool', 'review-tool']) });
  assert.equal(row(r, 'blocked-tool').status, 'blocked');
  assert.equal(r.label, 'blocked');
  assert.equal(r.reasoning_gaps.length, 0);
});

test('reasoning gaps are listed but never change the label', () => {
  const h = brief('valid-mixed-statuses.json');
  h.pieces = h.pieces.filter((p) => p.source_id === 'eligible-tool');
  delete h.reasoning;
  const r = reconcile({ handoff: h, catalog: CATALOG, policy: POLICY });
  assert.equal(r.label, 'policy_clean');
  assert.deepEqual(r.reasoning_gaps.map((g) => g.kind === 'unanswered' && g.field), ['irreducible_need', 'why', 'inherited_assumptions', 'non_negotiable_success', 'human_decision']);
  assert.equal(r.counts.reasoning_gap, 5);
});

test('the human decision counts as answered when the project states it', () => {
  const r = reconcile({ handoff: brief('valid-full.json'), catalog: CATALOG, policy: POLICY });
  assert.ok(!r.reasoning_gaps.some((g) => g.kind === 'unanswered' && g.field === 'human_decision'));
});

test('no policy, no catalog or no dependencies never reads as policy-clean', () => {
  const h = brief('valid-mixed-statuses.json');
  h.pieces = h.pieces.filter((p) => p.source_id === 'eligible-tool');
  assert.equal(reconcile({ handoff: h, catalog: CATALOG, policy: null }).label, 'policy_unavailable');
  assert.equal(reconcile({ handoff: h, catalog: CATALOG, policy: { orgs: [] } }).label, 'policy_unavailable');
  assert.equal(reconcile({ handoff: h, catalog: null, policy: POLICY }).label, 'catalog_unavailable');
  assert.equal(reconcile({ handoff: brief('valid-minimal.json'), catalog: CATALOG, policy: POLICY }).label, 'no_dependencies');
});

test('an ambiguous name is never auto-matched', () => {
  const h = brief('valid-mixed-statuses.json');
  h.pieces = [{ ...h.pieces[0]!, url: 'https://example.net/elsewhere', title: 'Twin' }];
  const cat: CatalogItem[] = [{ name: 'twin', url: '/a/', kind: 'tool', verification: 'verified' }, { name: 'Twin', url: '/b/', kind: 'tool', verification: 'verified' }];
  const r = reconcile({ handoff: h, catalog: cat, policy: POLICY });
  assert.equal(r.pieces[0]!.status, 'unmatched_dependency');
  assert.ok(r.pieces[0]!.ambiguousName);
});

test('canonicalUrl drops www., case, trailing slash, .git, query and fragment, and refuses other schemes', () => {
  assert.equal(canonicalUrl('https://www.GitHub.com/Org/Repo.git/?x=1#y'), 'github.com/org/repo');
  assert.equal(canonicalUrl('javascript:alert(1)'), null);
});

// The contract's invariant, run on every valid fixture against BOTH the test catalog and
// the real catalog and exclusion policy in this repository: no fixture may come out
// policy-clean while any dependency is blocked, unmatched, or unacknowledged.
function realCatalog(): CatalogItem[] {
  const root = fileURLToPath(new URL('../../content/docs/catalog/', import.meta.url));
  const files = [...readdirSync(root).map((f) => join(root, f)), ...readdirSync(join(root, 'datasets')).map((f) => join(root, 'datasets', f))].filter((f) => /\.mdx?$/.test(f));
  const types = new Set(['tool', 'framework', 'library', 'service', 'protocol', 'dataset']);
  return files.flatMap((f) => {
    const m = readFileSync(f, 'utf8').match(/^---\r?\n([\s\S]*?)\r?\n---/);
    if (!m) return [];
    const d = yaml.load(m[1]!) as Record<string, unknown>;
    if (!types.has(d.entry_type as string)) return [];
    // Mirrors src/pages/catalog.json.ts for the fields the reconciler reads.
    return [{ name: (d.dependency_name as string) ?? (d.title as string), url: '/', kind: d.entry_type === 'dataset' ? 'dataset' : 'tool', repo: (d.repo_url as string) ?? null, registry: (d.registry_url as string) ?? null, homepage: (d.homepage_url as string) ?? null, verification: (d.verification_status as string) ?? 'under_review', advisory: (d.origin_advisory as string) ?? null }];
  });
}
const REAL = { catalog: realCatalog(), policy: { orgs: loadExcludedOrgs(fileURLToPath(new URL('../../../enforcement/excluded-organizations.yaml', import.meta.url))), signals: loadProviderSignals(fileURLToPath(new URL('../../../enforcement/excluded-provider-signals.yaml', import.meta.url))) } };

for (const file of validFixtures) {
  for (const [name, catalog, policy] of [['test', CATALOG, POLICY], ['real', REAL.catalog, REAL.policy]] as const) {
    test(`${file} against the ${name} catalog: never policy-clean with an unresolved dependency`, () => {
      const r = reconcile({ handoff: brief(file), catalog: [...catalog], policy });
      const unresolved = r.pieces.filter((p) => ['blocked', 'unmatched_dependency'].includes(p.status) || p.also.includes('blocked') || (p.needsAck && !p.acknowledged));
      if (unresolved.length) assert.notEqual(r.label, 'policy_clean');
      for (const p of r.pieces) if (p.role === 'reference' || p.role === 'dataset') assert.equal(p.status, 'reference_only', `${p.source_id} must never be treated as something to install`);
    });
  }
}

test('the real catalog loads for the contract test', () => {
  assert.ok(REAL.catalog.length > 2000, `read ${REAL.catalog.length} catalog entries`);
  assert.ok(REAL.policy.orgs.length >= 3);
});

// Review finding (Dec 24): two advisory dependencies sharing one source_id were both
// acknowledged by a single tick and the brief read as policy-clean.
test('duplicate piece ids are refused, and can never produce policy-clean even if a caller skips the parser', () => {
  const h = brief('valid-mixed-statuses.json');
  const adv = h.pieces.find((p) => p.source_id === 'advisory-tool')!;
  const twins = [{ ...adv, source_id: 'dup' }, { ...adv, source_id: 'dup', title: 'Second advisory tool', url: 'https://github.com/example-org/advisory-tool-2' }];
  const cat: CatalogItem[] = [...CATALOG, { name: 'advisory-tool-2', url: '/catalog/advisory-tool-2/', kind: 'tool', repo: 'https://github.com/example-org/advisory-tool-2', verification: 'verified', advisory: 'meta' }];
  const raw = JSON.parse(readFileSync(spec('fixtures/valid-mixed-statuses.json'), 'utf8'));
  raw.pieces = twins;
  const parsed = parseHandoff(JSON.stringify(raw));
  assert.ok(!parsed.ok, 'the parser refuses the brief');
  assert.match(parsed.errors.join(' '), /share the id “dup”/);
  h.pieces = twins;
  const r = reconcile({ handoff: h, catalog: cat, policy: POLICY, acknowledged: new Set(['dup']) });
  assert.notEqual(r.label, 'policy_clean');
  assert.ok(r.pieces.every((p) => p.needsAck && !p.acknowledged));
});

test('a tool that is safe only with its lockdown recipe never carries over from a plan', () => {
  const h = brief('valid-minimal.json');
  const catalog = [...CATALOG, { name: 'mem0ai', url: '/catalog/mem0/', kind: 'tool', repo: 'https://github.com/mem0ai/mem0', verification: 'verified', deps: 'all', lockdownRecipe: '/recipes/mem0-provider-lockdown/' }];
  h.pieces = [{ source_id: 'mem0', title: 'Mem0', url: 'https://github.com/mem0ai/mem0', kind: 'tool', role: 'dependency', license: null, org: null }];
  const r = reconcile({ handoff: h, catalog, policy: { orgs: loadExcludedOrgs(), signals: loadProviderSignals() }, acknowledged: new Set(['mem0']) });
  assert.deepEqual([r.label, r.pieces[0]!.status, r.pieces[0]!.blocked], ['blocked', 'blocked', { by: 'needs', org: 'openai', needs: 'openai' }]);
});
