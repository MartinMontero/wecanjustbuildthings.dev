import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { REMOVED, isRemoved } from './lib/removed.ts';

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
  assert.ok(isRemoved({ name: 'Browser Use', ecosystem: 'py' }));
  assert.ok(isRemoved({ name: 'CAMEL-AI', ecosystem: 'py' }));
  for (const r of REMOVED) assert.ok(isRemoved(r), r.name);
  assert.equal(REMOVED.filter((r) => r.reason.includes('OpenAI')).length, 39);
});

test('every removed tool has a reason, and no page', () => {
  assert.ok(REMOVED.length >= 2);
  for (const r of REMOVED) {
    assert.ok(r.reason.length > 20, r.name);
    assert.equal(existsSync(`src/content/docs/catalog/${r.name}.mdx`), false, `${r.name} still has a page`);
  }
});
