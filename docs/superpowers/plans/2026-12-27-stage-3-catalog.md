# Sister-site redesign, Stage 3 (Catalog) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Let a builder start from what their project must do, see a short list of tools they can understand, and take the right one into Build, in English, Spanish and Arabic.

**Architecture:** The catalog data and `/catalog.json` stay as they are. One new pure module maps needs to filters. `CatalogExplorer.svelte` keeps its search and filter logic and gets a new layout. Build learns to accept a tool's page address as well as its name.

**Tech Stack:** Astro 7, Starlight, Svelte islands, plain CSS on `src/styles/tokens.css`, node:test, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-26-sister-site-redesign-design.md`

**Status:** waiting for Martin's approval. No Catalog code has changed.

## What is wrong today

Measured on the live site on 2026-12-27.

| What | Today | Target |
|---|---|---|
| Search box on a phone (390 x 844) | 1,164px down | On the first screen |
| First tool on a phone | 2,435px down, below every filter | Under 1,000px |
| Page length on a phone | 22,392px | Under 6,000px |
| Buttons, links and boxes on the page | 239 | 80 or fewer |
| Tools whose description is only their name and category | 1,036 of 1,331 | Labelled honestly, never in a need list |
| Tools filed under "Misc & Everything Else" | 682 of 1,331 | Not changed here |
| What shows first | `typescript`, `@types/node`, `tailwindcss`, `eslint`, `react` | Nine needs in plain words |
| "Build with this" on the Dart `atproto` page | Adds the Python tool | Adds the Dart tool |

## Decisions for Martin

1. **The missing descriptions.** Tested on the real catalog: with only described tools, "Store records" would list 0 tools and "Take payments" 2. So this stage must first write 58 descriptions, in the five small categories the needs depend on: databases (12), payments (11), sign-in (2), privacy (10) and hosting (23). *Suggested: yes, as Task 0. The other 978 become their own project later.*
2. **React and other tools that came from an excluded company** sit near the top of "Most used". They are allowed, with a warning. *Suggested: put them after the others in need lists, as Build already does. Search still finds them.*

## Approaches considered

1. **Needs first, same engine (chosen).** Reuses the need-to-category rules Build has now, so the two pages agree.
2. **Restyle only.** Moves the search up, but still opens on `@types/node`.
3. **Sort all 1,331 tools by hand first.** The best lists, but nothing improves until it is finished.

## Global Constraints

- Every current address keeps working, including `/build/?seed=<name>`.
- No change to catalog entries except the 58 descriptions in Task 0. No change to policy rules, enforcement, sign-in or admin pages.
- No new runtime dependencies, languages, or AI calls from the site.
- Verified, under review, blocked and origin labels always show on every tool. They are never folded away.
- The page never says or implies that the whole catalog is verified.
- Colours, sizes and spacing come from tokens. Logical CSS properties. Touch targets at least 44px for main actions.
- English, Spanish and Arabic change in the same commit. Protocol and product names stay English.
- Without JavaScript, the page still lists tools and explains the labels.
- Nothing merges to `main` without Martin's approval.

## Review Focus

- A need with few tools: the page says how many there are and offers search, and never pads the list. (Task 2)
- Two tools with one name, both in the build: each stays itself on the card, in the tray and in Build. (Task 1)
- An old saved project or link that uses a plain name: it still opens the same tool as before. (Task 1)
- Back button after opening a tool: the need, search and filters are still there. (Task 3)
- The catalog fails to load: the needs do not lead to an empty page, and "Try again" works. (Task 3)

## Files

| File | Job |
|---|---|
| `src/lib/catalog-needs.ts` (new) | The nine needs, and which tools belong to each |
| `src/lib/catalog-filter.ts` | Reads and writes the page address; spots missing descriptions |
| `src/lib/catalog-cta.ts`, `src/lib/studio-stack.ts` | Finding a tool by its page address |
| `src/components/catalog/strings.ts` (new) | Catalog text, moved out of the component |
| `src/components/CatalogExplorer.svelte` | The new layout |
| `src/components/overrides/PageTitle.astro` | "Build with this" sends the page address |
| `src/components/BuildStudio.svelte` | Accepts it |
| `src/content/docs/{,es/,ar/}catalog/index.mdx` | Shorter opening |
| `scripts/e2e-check.mjs` | New browser checks |

---

### Task 0: Describe the 58 tools the needs depend on

**Files:** Modify `description`, `what_it_does` and the matching body line of 58 entries in `src/content/docs/catalog/`.

- [ ] **Step 1:** List them with a script: a description that is only the name and category, in the five categories above, not blocked. Expected: 58.
- [ ] **Step 2:** For each, open the tool's own repository or registry page and write one or two plain sentences on what it does. Record the page read in the pull request. If a page cannot be read or does not say, leave the entry alone and list it. Never write from memory.
- [ ] **Step 3:** Change nothing else: not the license, commit, dates or status.
- [ ] **Step 4:** Spanish and Arabic pages for these entries: check whether a translation exists. If so, list it for the translation workflow, which only Martin starts.
- [ ] **Step 5: Run** `npm run check` and `npm run enforce`; expected: both pass. **Commit** `Describe the tools people need most, from their own pages`

### Task 1: The right tool goes into Build

**Files:** Modify `studio-stack.ts`, `PageTitle.astro`, `catalog-cta.ts`, `BuildStudio.svelte`, `CatalogExplorer.svelte`. Test: `studio-stack.test.ts`, `catalog-cta.test.ts`, `scripts/e2e-check.mjs`.

**Produces:**

```ts
// studio-stack.ts. `seed` is a page address ("/catalog/atproto-dart/") or a name.
export function resolveSeed(seed: string, items: { name: string; url: string; ecosystem?: string | null }[]): string | null; // the unique shown name
```

- [ ] **Step 1: Write the failing tests**

```ts
test('a page address finds that exact tool, and a plain name still works', () => {
  assert.equal(resolveSeed('/catalog/atproto-dart/', items), 'atproto (dart)');
  assert.equal(resolveSeed('/es/catalog/atproto-dart/', items), 'atproto (dart)');
  assert.equal(resolveSeed('atproto', items), 'atproto');
  assert.equal(resolveSeed('nothing-like-this', items), null);
});
```

  Browser check: "Build with this" on `/catalog/atproto-dart/` puts `atproto (dart)` in the build and not `atproto`. "Add to build" on both cards gives a tray count of 2.

- [ ] **Step 2: Run and see them fail:** `node --import tsx --test src/lib/studio-stack.test.ts src/lib/catalog-cta.test.ts`
- [ ] **Step 3: Implement.** `PageTitle.astro` sends the page address without its language prefix. Build resolves it once the catalog has loaded, before saving starts. The explorer names tools with `uniqueNames`.
- [ ] **Step 4: Run and see them pass. Commit** `Take the exact tool from its catalog page into Build`

### Task 2: What each need means

**Files:** Create `src/lib/catalog-needs.ts`, `src/lib/catalog-needs.test.ts`. Modify `catalog-filter.ts` and its test.

**Produces:**

```ts
export type NeedId = 'app' | 'identity' | 'privacy' | 'storage' | 'payments' | 'hosting' | 'network' | 'ai' | 'data';
export function toolsForNeed(need: NeedId, items: NeedItem[]): NeedItem[];
// catalog-filter.ts
export function hasDescription(it: { name: string; category: string; ecosystem: string; desc: string }): boolean;
```

| Need, in the builder's words | Where tools come from |
|---|---|
| Build the app itself | Frameworks & Libraries |
| Let people sign in | Auth Identity & Keys |
| Keep people safe and private | Security & Privacy |
| Store records | Databases & Storage |
| Take payments or donations | Bitcoin & Lightning |
| Put it online | Hosting Infra & Deploy |
| Connect to an open network | tools tagged `atproto` |
| Work with AI models | AI & Agents |
| Find open data | datasets |

A need list holds only tools with a real description that are not blocked. Order: verified first, then under review, with origin-flagged tools last, then by use.

- [ ] **Step 1: Write the failing tests:** `hasDescription` is false for `"node-fetch — Misc & Everything Else (js)."` and true for the Dart `atproto` text; no need list holds a blocked tool or a tool without a description; an origin-flagged tool never comes before a clean one; against the real catalog, every need has at least 3 results.
- [ ] **Step 2: Run and see them fail**
- [ ] **Step 3: Implement.** The first six needs use the same category names as `BuildStudio.svelte`. Move those names here and import them there, so the two cannot drift apart. If a need has under 3 results, stop and tell Martin; do not widen it quietly.
- [ ] **Step 4: Run and see them pass. Commit** `Map plain needs to catalog tools`

### Task 3: The new page

**Files:** Create `src/components/catalog/strings.ts`. Modify `CatalogExplorer.svelte`, the three `index.mdx` files, `scripts/e2e-check.mjs`, `TRANSLATIONS.md`.

- [ ] **Step 1: Write the failing browser checks**
  - At 390 x 844, the search box and at least two needs are on the first screen, above the bottom bar.
  - Choosing a need shows its tools and count, and the first tool starts within 1,000px.
  - The page is under 6,000px long on a phone and has 80 controls or fewer.
  - Every card shows its status with all folds closed. A tool without a description says "No description yet".
  - Filters are closed behind one button on phones, which says how many are on. On computers they are open.
  - `/catalog/?need=storage&q=sql` opens in that state. Opening a tool and going back keeps it.
  - `/es/catalog/` and `/ar/catalog/` pass the same checks.
- [ ] **Step 2: Build, run** `node scripts/e2e-check.mjs`, and see the new checks fail
- [ ] **Step 3: Implement**
  - Order: title and one line, search, "What does it need to do?" with nine needs, then results.
  - Show 12 tools at a time, with "Show more". Today it is 60.
  - "What the labels mean" and "About this catalog" fold below the results. All current text stays.
  - The link to Build moves below the needs, reworded for a builder who directs: "Not sure which parts you need? Describe the project in Build."
  - The need, search and filters are kept in the page address.
  - The no-JavaScript lists stay, and hide once the explorer is running.
- [ ] **Step 4: Rebuild, run again.** Expected: every check passes. **Commit** `Start the Catalog from what the project must do`

### Task 4: A tool's own page

**Files:** Modify `PageTitle.astro`, `src/styles/components.css`, `scripts/e2e-check.mjs`.

- [ ] **Step 1: Write the failing check:** on a phone, the tool's name, status and "Build with this" are all on the first screen, and an under-review tool says so beside the button.
- [ ] **Step 2: Run and see it fail**
- [ ] **Step 3: Implement**, with a link back to the Catalog that keeps the last search.
- [ ] **Step 4: Run and see it pass. Commit** `Show a tool's status beside its Build button`

### Task 5: Check everything and show Martin

- [ ] `gate.ps1`, then `gate.ps1 -SelfTest`: every proof passes
- [ ] Browser checks with plan import on, then off: no failures
- [ ] `npm run a11y` and `npm run audit:mobile`: no problems
- [ ] Lighthouse for `/catalog/` is no lower than on `main`
- [ ] One review of the whole branch by a fresh reviewer, then fix what matters
- [ ] Measure the table at the top again and show Martin the numbers with pictures. Nothing is pushed first.
