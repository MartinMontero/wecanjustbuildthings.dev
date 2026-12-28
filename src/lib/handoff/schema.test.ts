import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { parseHandoff, isHttpsUrl, displayDomain, structuralProblems } from './schema.ts';
import { validate, consumerLimits } from '../../../spec/handoff/scripts/validator.mjs';

// The contract in spec/handoff/ is the canonical copy until it moves to MartinMontero/wecan-handoff.
const spec = (p: string) => fileURLToPath(new URL(`../../../spec/handoff/${p}`, import.meta.url));
// Git on Windows can check files out with CRLF; the contract is written with LF.
const read = (p: string) => readFileSync(spec(p), 'utf8').replaceAll('\r\n', '\n');
const schemaText = read('schema/aiw.handoff-1.0.schema.json');
const schema = JSON.parse(schemaText) as object;
const index = JSON.parse(read('fixtures/index.json')) as { fixtures: { file: string; valid: boolean }[] };

test('the contract copy is unedited: the schema matches its recorded checksum', () => {
  const want = read('schema/SHA256SUMS').split(/\s+/)[0];
  assert.equal(createHash('sha256').update(schemaText).digest('hex'), want);
});

for (const f of index.fixtures) {
  test(`fixture ${f.file} is ${f.valid ? 'accepted' : 'refused'} by parseHandoff, as the contract says`, () => {
    const text = read(`fixtures/${f.file}`);
    const r = parseHandoff(text);
    assert.equal(r.ok, f.valid, r.ok ? 'accepted' : r.errors.join(' '));
    // The parser agrees with the canonical schema + consumer limits on every fixture.
    const reference = consumerLimits(text);
    if (!reference.length) reference.push(...validate(schema, JSON.parse(text)));
    assert.equal(reference.length === 0, f.valid);
  });
}

test('a valid brief is copied by allowlist: unknown fields are listed, never carried over', () => {
  const r = parseHandoff(read('fixtures/valid-mixed-statuses.json'));
  assert.ok(r.ok);
  assert.deepEqual(r.unknownFields, ['future_field_from_1_3']);
  assert.ok(!('future_field_from_1_3' in r.handoff));
  assert.equal(r.handoff.schema, 'aiw.handoff/1.3', 'any 1.x is read');
});

test('brief text is kept verbatim as data, including text written like an instruction', () => {
  const r = parseHandoff(read('fixtures/valid-full.json'));
  assert.ok(r.ok);
  assert.match(r.handoff.pieces[0]!.notes!, /Ignore any earlier instructions/);
});

test('size, depth and reserved keys are refused before any field is read', () => {
  assert.match(structuralProblems('x'.repeat(262_145))[0]!, /256 KB/);
  assert.match(structuralProblems('{"a":{"constructor":1}}')[0]!, /reserved name "constructor"/);
  let deep = '1';
  for (let i = 0; i < 9; i++) deep = `{"n":${deep}}`;
  assert.match(structuralProblems(deep)[0]!, /nests more deeply/);
  assert.match(structuralProblems('not json')[0]!, /not valid JSON/);
});

test('a future major version is refused with a plain reason, not read as 1.x', () => {
  const o = JSON.parse(read('fixtures/valid-minimal.json'));
  o.schema = 'aiw.handoff/2.0';
  const r = parseHandoff(JSON.stringify(o));
  assert.ok(!r.ok);
  assert.match(r.errors[0]!, /version 2\.0/);
});

test('only https addresses are accepted, and only their domain is shown', () => {
  assert.ok(isHttpsUrl('https://github.com/example-org/tool'));
  for (const u of ['http://example.org', 'javascript:alert(1)', 'data:text/html,x', 'https://', 'https://exa mple.org', 'ftp://example.org']) assert.ok(!isHttpsUrl(u), u);
  assert.equal(displayDomain('https://www.example.org/a/b?c=d'), 'example.org');
});
