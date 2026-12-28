import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadRows } from './build-catalog.ts';
import { GENERATED_LINE, assertGenerated, handwrittenPages, isHandwritten } from './lib/handwritten.ts';
import { baseSlug } from './slugify.ts';

const CATALOG = 'src/content/docs/catalog';

test('pages the generator did not write are recognised', () => {
  const pages = handwrittenPages(CATALOG);
  for (const slug of ['common-voice', 'index', 'mozilla-data-collective', 'rsky', 'rsky-pds']) assert.ok(pages.has(slug), slug);
  assert.equal(pages.has('zod'), false);
});

test('a full rebuild leaves rsky alone, although its source list still names it', () => {
  assert.match(readFileSync('data/atproto-seed.json', 'utf8'), /"name": "rsky"/);
  assert.deepEqual(loadRows().filter((r) => r.name === 'rsky'), []);
});

test('a different package that shares the name still gets its own page', () => {
  const pages = handwrittenPages(CATALOG);
  assert.equal(isHandwritten({ name: 'rsky', ecosystem: 'rust' }, pages), true);
  assert.equal(isHandwritten({ name: 'rsky', ecosystem: 'js' }, pages), false);
  assert.equal(isHandwritten({ name: 'index', ecosystem: 'js' }, pages), false);
});

test('a page someone rewrites later is protected without being added to a list', () => {
  const dir = mkdtempSync(join(tmpdir(), 'catalog-'));
  try {
    writeFileSync(join(dir, 'zod.mdx'), '---\r\ntitle: zod\r\necosystem: "js"\r\n---\r\n\r\nWritten by a person.\r\n');
    writeFileSync(join(dir, 'made.mdx'), readFileSync(`${CATALOG}/atproto-api.mdx`, 'utf8'));
    const pages = handwrittenPages(dir);
    assert.deepEqual([...pages.keys()], ['zod']);
    assert.equal(isHandwritten({ name: 'zod', ecosystem: 'js' }, pages), true);
  } finally {
    rmSync(dir, { recursive: true });
  }
  assert.equal(handwrittenPages('no/such/folder').size, 0);
});

/** Runs the real generator into a scratch folder. Every web request answers "not found". */
function rebuild(pages: Record<string, string>, args: (dir: string) => string[]): Record<string, string> {
  const dir = mkdtempSync(join(tmpdir(), 'catalog-out-'));
  try {
    for (const [file, text] of Object.entries(pages)) writeFileSync(join(dir, file), text);
    const offline = "data:text/javascript,globalThis.fetch=async()=>new Response('{}',{status:404})";
    const r = spawnSync(process.execPath, ['--import', 'tsx', '--import', offline, 'scripts/build-catalog.ts', '--out', dir, ...args(dir)], { encoding: 'utf8', timeout: 60_000 });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /Done: 1 entries/);
    return Object.fromEntries(readdirSync(dir).filter((f) => f.endsWith('.mdx')).map((f) => [f, readFileSync(join(dir, f), 'utf8')]));
  } finally {
    rmSync(dir, { recursive: true });
  }
}
const page = (name: string, ecosystem: string) => `---\r\ntitle: ${name}\r\ndependency_name: "${name}"\r\necosystem: ${ecosystem}\r\n---\r\n\r\nWritten by a person.\r\n`;

for (const file of ['', 'capital']) {
  test(`a rebuild into another folder leaves a hand-written page there untouched${file && ', whatever its capitals'}`, () => {
    const first = loadRows()[0]!; // the row the generator starts with
    const slug = baseSlug(first.name, first.ecosystem);
    const name = `${file ? slug[0]!.toUpperCase() + slug.slice(1) : slug}.mdx`;
    const mine = page(first.name, first.ecosystem);
    const after = rebuild({ [name]: mine }, () => ['--limit', '1']);
    assert.equal(after[name], mine);
    assert.equal(Object.keys(after).length, 2, 'the next row was built beside it');
  });
}

test('a different package with a look-alike name gets its own page instead of vanishing', () => {
  const mine = page('foo-bar', 'js');
  const rows = [{ name: 'foo-bar', ecosystem: 'js', entry_type: 'library', category: 'Test' }, { name: 'foo_bar', ecosystem: 'js', entry_type: 'library', category: 'Test' }];
  const after = rebuild({ 'foo-bar.mdx': mine }, (dir) => {
    writeFileSync(join(dir, 'rows.json'), JSON.stringify(rows));
    return ['--add', join(dir, 'rows.json')];
  });
  assert.deepEqual(Object.keys(after).sort(), ['foo-bar-js.mdx', 'foo-bar.mdx']);
  assert.equal(after['foo-bar.mdx'], mine);
  assert.match(after['foo-bar-js.mdx']!, /dependency_name: "foo_bar"/);
});

test('Python treats foo-bar and foo_bar as one package, and so do we', () => {
  const pages = new Map([['foo-bar', { name: 'Foo.Bar', ecosystem: 'py' }]]);
  assert.equal(isHandwritten({ name: 'foo_bar', ecosystem: 'py' }, pages), true);
  assert.equal(isHandwritten({ name: 'foo-baz', ecosystem: 'py' }, pages), false);
});

test('the last step refuses to write over a page a person wrote', () => {
  const dir = mkdtempSync(join(tmpdir(), 'catalog-'));
  try {
    const path = join(dir, 'zod.mdx');
    writeFileSync(path, page('zod', 'js'));
    assert.throws(() => assertGenerated(path), /written by a person/);
    writeFileSync(path, GENERATED_LINE);
    assert.doesNotThrow(() => assertGenerated(path));
    assert.doesNotThrow(() => assertGenerated(join(dir, 'new.mdx')));
  } finally {
    rmSync(dir, { recursive: true });
  }
});
