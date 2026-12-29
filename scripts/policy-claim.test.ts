import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GENERATED_LINE } from './lib/handwritten.ts';
import { lockedClaim, policyClaim } from './lib/policy-claim.ts';

const tested = JSON.parse(readFileSync('data/tool-tests.json', 'utf8')) as Record<string, { version: string }>;
const { tools } = JSON.parse(readFileSync('data/catalog-dependencies.json', 'utf8')) as { tools: Record<string, { depth: string }> };

test('a catalog page claims only what was read', () => {
  const wrong: string[] = [];
  for (const [slug, record] of Object.entries(tools)) {
    const text = readFileSync(`src/content/docs/catalog/${slug}.mdx`, 'utf8').replaceAll('\r\n', '\n');
    if (!text.includes(GENERATED_LINE) || /^origin_advisory:/m.test(text)) continue;
    const claim = tested[slug] ? lockedClaim(tested[slug].version) : policyClaim(record.depth);
    if (!text.includes(`${GENERATED_LINE}${claim}. See`)) wrong.push(slug);
  }
  assert.deepEqual(wrong, []);
});

test('an unread or missing record never reads as "no dependency"', () => {
  for (const depth of ['none', 'partial', undefined]) assert.doesNotMatch(policyClaim(depth), /declares no dependency/);
  assert.match(policyClaim('direct'), /declares no dependency/);
});

test("a tool that needs OpenAI's library says so, and never that it declares no dependency", () => {
  assert.deepEqual(Object.keys(tested).sort(), ['browser-use', 'haystack', 'mem0']);
  for (const slug of Object.keys(tested)) {
    const text = readFileSync(`src/content/docs/catalog/${slug}.mdx`, 'utf8');
    assert.doesNotMatch(text, /declares no dependency/, slug);
    assert.match(text, /needs OpenAI's own `openai` code library/, slug);
  }
});

test('every tool with a lockdown recipe points to it', () => {
  for (const tool of ['browser-use', 'goose', 'haystack', 'mem0', 'ollama']) {
    const text = readFileSync(`src/content/docs/catalog/${tool}.mdx`, 'utf8');
    assert.ok(text.includes(`/recipes/${tool}-provider-lockdown/`), tool);
    assert.match(text, /^provider_agnostic: true/m, tool);
  }
});
