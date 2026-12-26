import { test } from 'node:test';
import assert from 'node:assert/strict';
import { HOME } from './strings.ts';

/** Every string in a value, with the path that leads to it. */
function leaves(value: unknown, path = ''): [string, string][] {
  if (typeof value === 'string') return [[path, value]];
  return Object.entries(value as object).flatMap(([k, v]) => leaves(v, `${path}.${k}`));
}

test('all three languages have the same strings, and none is empty', () => {
  const keys = (lang: keyof typeof HOME) => leaves(HOME[lang]).map(([path]) => path);
  assert.deepEqual(keys('es'), keys('en'));
  assert.deepEqual(keys('ar'), keys('en'));
  for (const lang of ['en', 'es', 'ar'] as const) {
    for (const [path, text] of leaves(HOME[lang])) assert.ok(text.trim(), `${lang}${path} is empty`);
  }
});

test('the retired wording stays retired', () => {
  for (const [path, text] of leaves(HOME)) assert.doesNotMatch(text, /fabricat|fabricaci|تصنيع/i, path);
  assert.match(HOME.en.eyebrow, /^Open-source agentic development/);
});

// The Arabic heading font is a subset. These are the letters in the Arabic
// headings it was cut for; any other letter would show in a different typeface.
const FONT_LETTERS = '،؟ءأؤإئابةتثجحخدذرزسشصضطظعغـفقكلمنهوىيًَُِّْ';

test('Arabic headings use only letters the heading font has', () => {
  const t = HOME.ar;
  const headings = [
    t.leaveTitle, t.receiptsTitle, t.startTitle, t.thinkTitle,
    ...t.steps.map((s) => s.title),
    ...Object.values(t.starts).map((s) => s.title),
  ];
  for (const heading of headings) {
    const missing = [...heading].filter((c) => /[\u0600-\u06FF]/.test(c) && !FONT_LETTERS.includes(c));
    assert.deepEqual(missing, [], heading);
  }
});
