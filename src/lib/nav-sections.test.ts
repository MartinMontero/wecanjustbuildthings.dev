import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sectionOf, sectionHref, trimSidebar, type Section, type SidebarItem } from './nav-sections.ts';

const cases: [string, Section | null][] = [
  ['/', 'start'], ['/es', 'start'], ['/ar/', 'start'],
  ['/start/', 'learn'], ['/es/guides/connect-github/', 'learn'],
  ['/policies/enforcement/', 'learn'], ['/recipes/', 'learn'], ['/about/', 'learn'],
  ['/catalog/', 'catalog'], ['/es/catalog/atproto-api/', 'catalog'],
  ['/check/', 'check'], ['/build/', 'build'], ['/ar/build/models/', 'build'],
  ['/builders/', 'learn'], ['/404/', null], ['/404.html', null],
];
for (const [path, want] of cases) test(`${path} is ${want}`, () => assert.equal(sectionOf(path), want));

test('links stay in the language of the page', () => {
  assert.equal(sectionHref('learn', 'en'), '/start/');
  assert.equal(sectionHref('start', 'es'), '/es/');
  assert.equal(sectionHref('build', 'ar'), '/ar/build/');
});

test('the sidebar keeps only the current destination and drops empty groups', () => {
  const link = (href: string) => ({ type: 'link' as const, href });
  const group = (...entries: SidebarItem[]) => ({ type: 'group' as const, entries });
  const all = [group(link('/start/')), group(link('/build/'), link('/check/'), link('/build/cost/')), group(link('/catalog/'))];
  assert.deepEqual(trimSidebar(all, 'build'), [group(link('/build/'), link('/build/cost/'))]);
  assert.deepEqual(trimSidebar(all, 'learn'), [group(link('/start/'))]);
  assert.deepEqual(trimSidebar(all, 'check'), []);
  assert.deepEqual(trimSidebar(all, null), []);
});
