import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { loadExcludedOrgs } from '../enforcement/config.ts';
import { loadRows } from './build-catalog.ts';
import type { Ecosystem } from '../enforcement/types.ts';
import { originOf } from './lib/origin.ts';
import { REMOVED, isRemoved } from './lib/removed.ts';
import { baseSlug } from './slugify.ts';

test('a removed tool cannot be brought back by the import', () => {
  assert.equal(isRemoved({ name: 'rocksdb', ecosystem: 'rust' }), true);
  assert.equal(isRemoved({ name: 'ZSTD', ecosystem: 'rust' }), true);
  assert.equal(isRemoved({ name: 'rocksdb', ecosystem: 'go' }), false, 'another package with the same name is judged on its own');
  assert.equal(isRemoved({ name: 'serde', ecosystem: 'rust' }), false);
});

test('the 16 tools that require OpenAI code are gone and stay gone', () => {
  const gone = 'agentscope agentverse babyagi camel-ai cognee composio crewai deepeval gpt-engineer gptme khoj metagpt opik preloop ragas vocode'.split(' ');
  for (const name of gone) assert.ok(REMOVED.some((r) => r.name === name), name);
});

test('a removed tool is recognised by the display name an import would use', () => {
  assert.ok(isRemoved({ name: 'GPT_Pilot', ecosystem: 'py' }));
  assert.ok(isRemoved({ name: 'CAMEL-AI', ecosystem: 'py' }));
  for (const r of REMOVED) assert.ok(isRemoved(r), r.name);
  assert.equal(REMOVED.filter((r) => r.reason.includes("OpenAI's own code library")).length, 36);
});

test('Browser Use, Haystack and Mem0 are back, with their lockdown recipes', () => {
  for (const name of ['browser-use', 'Haystack', 'Mem0']) assert.equal(isRemoved({ name, ecosystem: 'py' }), false, name);
});

test('AI tools that can be pointed at a banned company stay out until they have a lockdown recipe', () => {
  assert.equal(REMOVED.filter((r) => r.reason.includes('lockdown recipe')).length, 68);
  assert.ok(isRemoved({ name: 'LLM Guard', ecosystem: 'py' }), 'needs tiktoken, which OpenAI makes');
  assert.ok(isRemoved({ name: 'OpenCode', ecosystem: 'js' }));
  assert.ok(isRemoved({ name: 'AnythingLLM', ecosystem: 'js' }));
  assert.equal(isRemoved({ name: 'Goose', ecosystem: 'rust' }), false, 'Goose has its recipe');
  assert.equal(isRemoved({ name: 'Ollama', ecosystem: 'go' }), false, 'Ollama has its recipe');
  assert.ok(isRemoved({ name: 'SWE-agent', ecosystem: 'py' }));
});

test('a full rebuild leaves removed tools out, although its source list still names them', () => {
  const source = readFileSync('data/aos-dependency-audit.csv', 'utf8');
  assert.match(source, /^zstandard,py,/m);
  const rows = loadRows();
  assert.ok(rows.length > 1000);
  assert.deepEqual(rows.filter(isRemoved).map((r) => r.name), []);
});

test('Python zstandard bundles the same Meta code as Rust zstd', () => {
  assert.equal(isRemoved({ name: 'zstandard', ecosystem: 'py' }), true);
});

test('Void stays out while OpenAI\'s Codex is one of its parts', () => {
  assert.ok(isRemoved({ name: 'Void', ecosystem: 'js' }));
});

test('Quivr stays out while it pulls in code Meta made', () => {
  assert.equal(isRemoved({ name: 'Quivr', ecosystem: 'py' }), true);
});

test('a library Meta made keeps its label when its repository moves to another account', () => {
  const orgs = loadExcludedOrgs();
  const dir = 'src/content/docs/catalog';
  const labelled = readdirSync(dir)
    .filter((f) => f.endsWith('.mdx'))
    .map((f) => readFileSync(`${dir}/${f}`, 'utf8'))
    .filter((t) => /^origin_advisory: "meta"$/m.test(t))
    .map((t) => ({ name: /^dependency_name: "(.*)"$/m.exec(t)![1]!, ecosystem: /^ecosystem: "(.*)"$/m.exec(t)![1]! }));
  assert.ok(labelled.length >= 12);
  for (const row of labelled) assert.equal(originOf(row, 'react', orgs), 'meta', row.name);
  assert.equal(originOf({ name: 'react', ecosystem: 'js' }, undefined, orgs), 'meta');
  assert.equal(originOf({ name: 'some-new-tool', ecosystem: 'js' }, 'facebook', orgs), 'meta');
  assert.equal(originOf({ name: 'react-hook-form', ecosystem: 'js' }, 'react-hook-form', orgs), undefined);
});

test('every removed tool has a reason, and no page', () => {
  assert.ok(REMOVED.length >= 2);
  // Page addresses, not display names: "GPT Pilot" lives at gpt-pilot.mdx.
  assert.equal(baseSlug('GPT Pilot', 'py'), 'gpt-pilot');
  assert.equal(baseSlug('GitHub Agentic Workflows (gh-aw)', 'go'), 'github-agentic-workflows-gh-aw');
  const pages = new Set(readdirSync('src/content/docs/catalog'));
  for (const r of REMOVED) {
    assert.ok(r.reason.length > 20, r.name);
    const page = `${baseSlug(r.name, r.ecosystem as Ecosystem)}.mdx`;
    assert.equal(pages.has(page), false, `${r.name} still has a page: ${page}`);
  }
});
