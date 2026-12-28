import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GENERATED_LINE } from './lib/handwritten.ts';
import { policyClaim } from './lib/policy-claim.ts';

const { tools } = JSON.parse(readFileSync('data/catalog-dependencies.json', 'utf8')) as { tools: Record<string, { depth: string }> };

test('a catalog page claims only what was read', () => {
  const wrong: string[] = [];
  for (const [slug, record] of Object.entries(tools)) {
    const text = readFileSync(`src/content/docs/catalog/${slug}.mdx`, 'utf8').replaceAll('\r\n', '\n');
    if (!text.includes(GENERATED_LINE) || /^origin_advisory:/m.test(text)) continue;
    if (!text.includes(`${GENERATED_LINE}${policyClaim(record.depth)}. See`)) wrong.push(slug);
  }
  assert.deepEqual(wrong, []);
});

test('an unread or missing record never reads as "no dependency"', () => {
  for (const depth of ['none', 'partial', undefined]) assert.doesNotMatch(policyClaim(depth), /declares no dependency/);
  assert.match(policyClaim('direct'), /declares no dependency/);
});

test('the Goose and Ollama pages point to their lockdown recipes', () => {
  for (const tool of ['goose', 'ollama']) {
    const text = readFileSync(`src/content/docs/catalog/${tool}.mdx`, 'utf8');
    assert.ok(text.includes(`/recipes/${tool}-provider-lockdown/`), tool);
    assert.match(text, /^provider_agnostic: true/m, tool);
  }
});
