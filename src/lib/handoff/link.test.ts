import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createInflateRaw, deflateRawSync } from 'node:zlib';
import { Duplex } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { readPlanLink, unpack, LINK_LIMITS } from './link.ts';
import { parseHandoff } from './schema.ts';

const fixture = (f: string) => JSON.parse(readFileSync(fileURLToPath(new URL(`../../../spec/handoff/fixtures/${f}`, import.meta.url)), 'utf8'));
const { links } = fixture('links.json') as { links: { name: string; data: string; ok: boolean; same_as?: string; reason?: string }[] };
const pack = (b: Buffer | string) => '1.' + deflateRawSync(b).toString('base64url');

for (const l of links) test(`link: ${l.name}`, async () => {
  const r = await readPlanLink(l.data);
  if (l.ok) {
    assert.ok(r.ok);
    assert.deepEqual(JSON.parse(r.text), fixture(l.same_as!));
    assert.ok(parseHandoff(r.text).ok);
  } else assert.deepEqual(r, { ok: false, problem: l.reason });
});

test('a plan of exactly the size limit opens, and words in any script survive', async () => {
  const full = ' '.repeat(LINK_LIMITS.maxBytes);
  assert.deepEqual(await readPlanLink(pack(full)), { ok: true, text: full });
  assert.deepEqual(await readPlanLink(pack('مخطط ñ 🔥')), { ok: true, text: 'مخطط ñ 🔥' });
});

test('an empty link, bytes that are not text, and extra bytes at the end are refused', async () => {
  const extra = '1.' + Buffer.concat([deflateRawSync('{}'), Buffer.from('more')]).toString('base64url');
  for (const bad of ['', '1.', 'x', '1.A', pack(Buffer.from([0xff, 0xfe, 0xfd])), extra]) assert.deepEqual(await readPlanLink(bad), { ok: false, problem: 'unreadable' }, bad);
});

test('the shared examples give the same answers in an engine that ignores extra bytes, as Node 22 does', async () => {
  const real = globalThis.DecompressionStream;
  try {
    globalThis.DecompressionStream = class { constructor() { return Duplex.toWeb(createInflateRaw()) as object; } } as unknown as typeof DecompressionStream;
    for (const l of links) {
      const r = await readPlanLink(l.data);
      assert.equal(r.ok ? 'ok' : r.problem, l.ok ? 'ok' : l.reason, l.name);
    }
  } finally { globalThis.DecompressionStream = real; }
});

test('no good example link holds what may travel only in a file', () => {
  for (const l of links.filter((x) => x.ok)) {
    const plan = fixture(l.same_as!) as { source_brief_markdown?: string; pieces: { notes?: string }[] };
    assert.equal(plan.source_brief_markdown, undefined, l.name);
    assert.ok(plan.pieces.every((x) => x.notes === undefined), l.name);
  }
});

test('a link that expands without end is stopped soon after the limit', async () => {
  let pulled = 0;
  const endless = new ReadableStream<Uint8Array>({ pull(c) { pulled += 65_536; c.enqueue(new Uint8Array(65_536)); } });
  assert.equal(await unpack(endless, LINK_LIMITS.maxBytes), null);
  assert.ok(pulled <= LINK_LIMITS.maxBytes + 3 * 65_536, `read ${pulled}`);
});

test('a browser that cannot unpack says so', async () => {
  const real = globalThis.DecompressionStream;
  try {
    for (const fake of [undefined, class { constructor() { throw new TypeError('deflate-raw'); } }]) {
      globalThis.DecompressionStream = fake as unknown as typeof DecompressionStream;
      assert.deepEqual(await readPlanLink(links[0]!.data), { ok: false, problem: 'unsupported' });
    }
  } finally { globalThis.DecompressionStream = real; }
});
