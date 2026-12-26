# Sister-site redesign, Stage 1 (menu and Home) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Give WeCan a five-destination menu and a Home page with one clear path, in English, Spanish and Arabic.

**Architecture:** One pure module decides which destination a page belongs to. Starlight route middleware uses it to trim the sidebar, and one nav component uses it for the rail (computers) and bar (phones). Home stays a splash page: the Hero override plus small Astro components, with the existing prose kept in MDX disclosures.

**Tech Stack:** Astro 7.4, Starlight 0.43, plain CSS on `src/styles/tokens.css`, node:test, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-26-sister-site-redesign-design.md`

Later stages (Build, Catalog, remaining pages and links from the workbench) each get their own plan.

## Global Constraints

- Every current page keeps its address.
- WeCan keeps its green, its lettering and its stamp.
- No new runtime dependencies, no new languages, no AI calls from the site.
- No change to policy rules, enforcement, catalog data, sign-in or admin pages.
- Colours, sizes and spacing come from tokens. No raw hex or `--sl-*` in new components.
- English, Spanish and Arabic change in the same commit. Use logical CSS properties.
- One filled button per view. Text at least 4.5:1, touch targets at least 48px in the menu.
- Existing workflow files are not edited. Checks are only added.
- Nothing merges to `main` without Martin's approval.

## Review Focus

- A catalog page with no translation (`/es/catalog/atproto-api/`) lights Catalog and links stay in Spanish. (Tasks 1, 2)
- The 404 page shows the menu with nothing marked current. (Tasks 1, 2)
- Arabic puts the rail on the right and never covers content. (Task 2)
- Phone visitors can still change language and theme on pages with no sidebar. (Task 2)
- With JavaScript off, the menu and every Home disclosure still work. (Tasks 2, 3)

## Files

| File | Job |
|---|---|
| `src/lib/nav-sections.ts` (new) | Which destination a path belongs to, its links, and the trimmed sidebar |
| `src/route-middleware.ts` (new) | Applies the trimmed sidebar to each page |
| `src/components/PrimaryNav.astro` (new, replaces `BottomNav.astro`) | Rail and bar |
| `src/components/home/strings.ts` (new) | Home text in three languages |
| `src/components/home/HomeLoop.astro` (new) | The You, WeCan, Your AI picture |
| `src/components/home/HomeBody.astro` (new, replaces `WorkOrderGrid.astro`) | What you leave with, receipts, starting points |
| `scripts/e2e-check.mjs` | New browser checks |
| `data/public-routes.json` (new) | Addresses that must keep working |

---

### Task 1: Destinations and the trimmed sidebar

**Files:** Create `src/lib/nav-sections.ts`, `src/lib/nav-sections.test.ts`, `src/route-middleware.ts`. Modify `astro.config.mjs` (`routeMiddleware: './src/route-middleware.ts'`).

**Produces:**

```ts
export type Lang = 'en' | 'es' | 'ar';
export type Section = 'start' | 'learn' | 'catalog' | 'check' | 'build';
export const SECTIONS: readonly Section[]; // order: start, learn, catalog, check, build
export function langOf(pathname: string): Lang;
export function sectionOf(pathname: string): Section | null; // null only for the 404 page
export function sectionHref(section: Section, lang: Lang): string;
export function trimSidebar<T extends SidebarItem>(entries: T[], section: Section | null): T[];
export type SidebarItem =
  | { type: 'link'; href: string }
  | { type: 'group'; entries: SidebarItem[] };
```

- [ ] **Step 1: Write the failing tests** in `src/lib/nav-sections.test.ts`

```ts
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
```

- [ ] **Step 2: Run them.** `node --import tsx --test src/lib/nav-sections.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3: Implement the module.** Match whole path segments, so `/builders/` is not Build. `trimSidebar` returns `[]` for `start`, `catalog`, `check` and `null`: those pages have no second menu.
- [ ] **Step 4: Add the middleware.** Export `onRequest = defineRouteMiddleware((context) => void)` from `@astrojs/starlight/route-data`. It sets `starlightRoute.sidebar` to the trimmed list and `starlightRoute.hasSidebar` to false when that list is empty. Leave `pagination` alone on Learn pages; clear `prev` and `next` elsewhere.
- [ ] **Step 5: Run the tests and `npm run check`.** Expected: PASS, 0 errors.
- [ ] **Step 6: Commit** `Sort every page under one of five destinations`.

### Task 2: One menu, as a rail or a bar

**Files:** Create `src/components/PrimaryNav.astro`, `data/public-routes.json`. Delete `src/components/BottomNav.astro`. Modify `src/components/overrides/Header.astro`, `src/components/overrides/Footer.astro`, `src/styles/tokens.css` (`--rail-size: 6rem`), `src/styles/components.css`, `scripts/e2e-check.mjs`.

**Consumes:** everything Task 1 produces. **Produces:** `nav.wcb-nav` holding five `a.wcb-nav__link`, the current one with `aria-current="page"`.

Labels: en `Start, Learn, Catalog, Check, Build` · es `Inicio, Aprender, Catálogo, Verificar, Construir` · ar `الرئيسية, تعلّم, الكتالوج, افحص, ابنِ`.

- [ ] **Step 1: Record the addresses.** Write every non-catalog path from the live `sitemap-0.xml` to `data/public-routes.json`, sorted.
- [ ] **Step 2: Write the failing browser checks** in the `TESTS` list of `scripts/e2e-check.mjs`
  - `Every public address still works`: each path in `data/public-routes.json` exists as a page in `dist`.
  - `Menu marks the current destination`: `/`, `/es/catalog/atproto-api/`, `/ar/build/models/` and `/policies/` each have exactly one `aria-current`, on Start, Catalog, Build and Learn. `/404.html` has five links and none current.
  - `Rail never covers content`: at 1280x900 and 640x900, on `/`, `/start/`, `/build/` and `/ar/start/`, the rail's box does not overlap the box of `main`, the header or the sidebar. In Arabic its right edge equals the viewport width.
  - `Bar on phones`: at 320x700 in all three languages, the bar sits at the bottom, each link is at least 48px tall, no label is cut off, and the page does not scroll sideways.
  - `Phone visitors can change language and theme`: at 375x812 on `/`, `/check/` and `/catalog/`, the footer has a visible language select and theme select.
  - `Menu works without JavaScript`: in a context with `javaScriptEnabled: false`, clicking Build on `/` opens `/build/`.
- [ ] **Step 3: Run** `npm run build`, then `npm run test:e2e`. Expected: the new menu checks FAIL and the existing checks PASS.
- [ ] **Step 4: Build `PrimaryNav.astro`.** Fixed to the inline-start edge at 600px and wider, fixed to the bottom below that. Reuse the four existing line icons and add an open book for Learn. The current item has a filled pill, bold label and colour, so it never relies on colour alone.
- [ ] **Step 5: Make room for the rail.** Offset the body, fixed header and fixed sidebar by `--rail-size` at 600px and wider. Remove "Tools" and "Catalog" duplication only through Task 1's trimming; leave the sidebar config as it is, so search and page order do not change.
- [ ] **Step 6: Add language and theme to the footer below 800px,** using Starlight's own `LanguageSelect` and `ThemeSelect`.
- [ ] **Step 7: Run** build, `test:e2e` and `a11y`. Expected: all PASS.
- [ ] **Step 8: Commit** `Replace nine menu groups with five destinations`.

### Task 3: Home with one path

**Files:** Create `src/components/home/strings.ts`, `src/components/home/strings.test.ts`, `src/components/home/HomeLoop.astro`, `src/components/home/HomeBody.astro`. Modify `src/components/overrides/Hero.astro`, `src/content/docs/index.mdx`, `src/content/docs/es/index.mdx`, `src/content/docs/ar/index.mdx`, `scripts/e2e-check.mjs`. Delete `src/components/WorkOrderGrid.astro` (only the three Home pages use it).

**Consumes:** `Lang`, `sectionHref`. **Produces:** `HOME: Record<Lang, HomeStrings>`.

English copy, which Spanish and Arabic follow in meaning:

- Line above the title: `Open-source agentic development · community-owned`. es `Desarrollo agéntico de código abierto · de la comunidad`. ar `تطوير مفتوح المصدر بوكلاء الذكاء الاصطناعي · ملك للمجتمع`.
- Promise: `You know what your community needs. Your AI agent writes the code. WeCan checks the parts, so you can trust what you ship.`
- Buttons: `Start building` (filled, `/build/`), `First, show me how it works` (text, `/start/`).
- Picture: You decide, WeCan checks, Your AI builds. Arrows: goal and rules, checked plan, working version.
- `What you leave with`: Describe (a clear goal, and rules your AI must follow), Blueprint (parts you can inspect, each with its receipt), Build it (a prompt, a plan and a starter project to download).
- `Every claim has a receipt`: In the catalog, Needs a person, Blocked. Each has an icon, a word and a colour.
- `Where are you starting from?`: idea `/build/`; plan from the workbench `/build/#handoff-head`; need a tool `/catalog/`; have a project `/check/`.
- `The thinking behind it`: four native `<details>` holding all of today's Home prose, including both WorkOrder groups' text.
- Last line links to `https://fire.wecanjustbuildthings.dev`.

The workbench plan option shows in English only until Stage 2, because the import screen is English only today.

- [ ] **Step 1: Write the failing tests** in `strings.test.ts`
  - All three languages have the same keys, and no value is empty.
  - No value matches `/fabricat|fabricaci|تصنيع/i`.
  - Every Arabic heading uses only characters found in the Arabic headings already on `main`, which the subset font covers. Store that character list in the test.
- [ ] **Step 2: Write the failing browser checks**
  - `Home has one main action`: each language has exactly one `.btn--primary, .sl-link-button.primary` in `main`, and it opens that language's Build page.
  - `Home says agentic development`: `/` contains `Open-source agentic development`, and no Home page matches the pattern above.
  - `Home keeps its substance`: with JavaScript off, opening all four disclosures on `/` shows `document evictions without exposing tenants`, `gives the agent hands`, `Mozilla Data Collective` and `fork the whole project`.
  - `Home fits a phone`: at 320px in all three languages, there is no sideways scroll.
- [ ] **Step 3: Run both.** Expected: FAIL.
- [ ] **Step 4: Build Home** to match the approved mockup. Keep the "Verified" stamp, placed with the receipts. The picture is inline SVG with a text alternative in the page's language, and mirrors in Arabic.
- [ ] **Step 5: Run** unit tests, build, `test:e2e`, `a11y` and `audit:mobile`. Expected: all PASS.
- [ ] **Step 6: Commit** `Give Home one promise, one path and one main button`.

### Task 4: Records, full checks and preview

**Files:** Modify `DESIGN.md` (section 9 menu non-goal, section 3 landing), `RECIPE.md` (new "Menu and Home" row), `gate.ps1` (its matching proof and totals), `CHANGELOG.md`, `TRANSLATIONS.md`.

- [ ] **Step 1: Update the records.** The RECIPE proof is `node --import tsx --test src/lib/nav-sections.test.ts src/components/home/strings.test.ts` printing `fail 0`. Note in `TRANSLATIONS.md` that the new Spanish and Arabic text still needs a fluent reader.
- [ ] **Step 2: Run** `./gate.ps1 -SelfTest`, then `./gate.ps1`. Expected: `SELF-TEST PASS`, then all subsystems PASS.
- [ ] **Step 3: Run** `npm run test:e2e`, `npm run a11y`, `npm run audit:mobile` and `npm run lhci`. Expected: all PASS, with speed at least 0.9 and accessibility at least 0.95.
- [ ] **Step 4: Compare screenshots** of Home, Learn, Build, Catalog and Check at 375, 768 and 1280px, light and dark, in English and Arabic. Fix anything clipped, overlapping or misaligned.
- [ ] **Step 5: Commit** `Record the new menu and Home`, then ask Martin before pushing the branch for a preview and opening a pull request.
