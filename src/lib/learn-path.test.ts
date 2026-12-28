import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync } from 'node:fs';
import { sectionOf, type Lang } from './nav-sections.ts';
import { LEARN_PATH, REFERENCE, nextInPath, stepOf } from './learn-path.ts';

const LANGS: Lang[] = ['en', 'es', 'ar'];
const file = (path: string, lang: Lang) => {
  const base = `src/content/docs${lang === 'en' ? '' : `/${lang}`}${path.replace(/\/$/, '')}`;
  return [`${base}.mdx`, `${base}.md`, `${base}/index.mdx`, `${base}/index.md`].find((f) => existsSync(f));
};
const inPath = LEARN_PATH.flatMap((s) => s.pages.map((p) => p.path));
const inReference = REFERENCE.flatMap((g) => g.pages.map((p) => p.path));

test('every Learn page is in exactly one step or in Reference', () => {
  const pages = (readdirSync('src/content/docs', { recursive: true }) as string[])
    .map((f) => f.replaceAll('\\', '/'))
    .filter((f) => /\.mdx?$/.test(f) && !/^(es|ar|catalog)\//.test(f))
    .map((f) => `/${f.replace(/\.mdx?$/, '').replace(/(^|\/)index$/, '')}/`.replace('//', '/'))
    .filter((p) => sectionOf(p) === 'learn' && p !== '/start/');
  assert.deepEqual([...inPath, ...inReference].sort(), pages.sort());
});

test('there are five steps, each named in every language, and every page in them is translated', () => {
  assert.equal(LEARN_PATH.length, 5);
  for (const lang of LANGS) {
    for (const s of LEARN_PATH) {
      assert.ok(s.title[lang] && s.why[lang], `${s.id} ${lang}`);
      for (const p of s.pages) assert.ok(p.title[lang] && file(p.path, lang), `${p.path} ${lang}`);
    }
  }
});

test('"next" walks the whole path once and ends at Build, in every language', () => {
  for (const lang of LANGS) {
    const prefix = lang === 'en' ? '' : `/${lang}`;
    const seen: string[] = [];
    let at = `${prefix}/start/`;
    while (at !== `${prefix}/build/`) {
      const next = nextInPath(at);
      assert.ok(next && next.title && !seen.includes(next.href), at);
      at = next.href;
      seen.push(at);
    }
    assert.deepEqual(seen, [...inPath, '/build/'].map((p) => prefix + p));
  }
});

test('Reference pages lead back to the path, and pages outside Learn have no next', () => {
  assert.equal(nextInPath('/es/privacy/')?.href, '/es/start/');
  assert.equal(nextInPath('/ar/pie/about/')?.href, '/ar/pie/baking-pie/', 'PIE is read in its own order');
  assert.equal(nextInPath('/pie/appendix/')?.href, '/start/');
  assert.equal(nextInPath('/catalog/'), null);
  assert.equal(nextInPath('/build/'), null);
});

test('a page knows which step it is in, with or without the last slash', () => {
  assert.equal(stepOf('/ar/method/ten-questions/')?.number, 2);
  assert.equal(stepOf('/method')?.number, 2);
  assert.equal(stepOf('/pie/cooking/'), null);
});

test('steps 2 and 4 offer their tool beside the next page', () => {
  assert.match(LEARN_PATH[1]!.aside!.href, /^https:\/\/fire\.wecanjustbuildthings\.dev/);
  assert.equal(LEARN_PATH[3]!.aside!.href, '/build/');
});
