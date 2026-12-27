# Sister-site redesign, Stage 2 (Build page) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the Build page into one guided path (Describe, Blueprint, Build it) that starts fresh or from a checked workbench plan, in English, Spanish and Arabic.

**Architecture:** `BuildStudio.svelte` keeps its logic and its generated files. One pure module decides what a checked plan may bring in. The import screen moves inside the Studio as a first choice. Layout changes fold detail away; nothing is deleted.

**Tech Stack:** Astro 7.4, Starlight 0.43, Svelte islands, plain CSS on `src/styles/tokens.css`, node:test, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-26-sister-site-redesign-design.md`

**Status:** waiting for Martin's approval. No site code has changed.

## What is wrong today

Measured on the live site on 2026-12-27.

| What | Today | Target |
|---|---|---|
| Where the builder starts on a phone (390 x 844) | 993px down, below the first screen | Both first choices visible without scrolling |
| Controls showing at once on step 2, three pieces | 42 | 20 or fewer |
| Step 2 page height on a phone, three pieces | 4612px | Under 3000px |
| Main button on steps 1 and 2 | White: `.nav button` overrides `.primary` | The only filled button on the page |
| Fold-out labels on step 2 | Pushed to the far side, away from their arrow | Beside their arrow |
| Import screen | Shows a check, then stops. English only | Carries on into step 1, in three languages |
| Returning from GitHub | Always to the English page | Same language as before |

## Approaches considered

1. **Reshape the page around the existing logic (chosen).** The rules that pick tools and write files stay put, so risk stays in the layout.
2. **Restyle only.** Quicker, but the import would still lead nowhere and step 2 would still be long.
3. **Rewrite Build Studio.** Cleaner code, but it puts the generated files and policy checks at risk for no visible gain.

## Global Constraints

- Every current address keeps working, including `/build/?seed=`, `/build/?gh=` and `/build/#handoff-head`.
- No change to policy rules, enforcement, catalog data, sign-in or admin pages.
- No new runtime dependencies, no new languages, no AI calls from the site.
- Generated files change in one way only: the license fix in Task 4.
- The policy pause on step 3 still blocks every way of taking the starter, including copying.
- Verification status, advisories and conflicts always show. They are never folded away.
- Plan files are read in the browser. Nothing in them is sent anywhere.
- Colours, sizes and spacing come from tokens. Logical CSS properties. One filled button per view. Touch targets at least 44px for main actions.
- English, Spanish and Arabic change in the same commit. Protocol and product names stay English.
- Existing workflow files are not edited. Checks are only added.
- Nothing merges to `main` without Martin's approval.

## The rule for text from a plan

The approved design says a checked plan fills in the first step. Text in that step
becomes part of the constitution, spec and prompt that an AI agent reads. Contract
rule D7 says text from a brief is never placed where an agent would read it as
instructions. Both can hold only if the builder adopts the words first. Proposed
new decision, for Martin to approve:

> **D10. Text a builder adopts.** The project name, goal, reason and definition of
> success may fill in WeCan's first step. They appear in full, in boxes the builder
> can edit, with a line saying these words become instructions for their AI. They
> reach a generated file only after the builder moves on from that step. Nothing
> else from a brief is ever placed in a generated file: not notes, piece titles,
> the written plan, open questions or custom rules.

## Review Focus

- A plan whose goal contains instructions aimed at an AI: the builder sees all of it before it can reach a file. (Tasks 1, 3)
- Opening a plan while another project is in progress: nothing is replaced until the builder says so. (Task 3)
- The policy or catalog fails to load: words may carry over, tools may not, and the page says why. (Tasks 1, 2)
- Changing language or reloading halfway: the builder returns to the same step with their work. (Task 3)
- A plan with every piece blocked: step 2 lists what was left out and never implies the plan itself passed. (Task 4)

## Files

| File | Job |
|---|---|
| `src/lib/handoff/carry.ts` (new) | Decides what a checked plan may bring in |
| `src/lib/build-session.ts` | Remembers which plan was used and what was left out |
| `src/components/HandoffImport.svelte` | The check, in three languages, ending in "Carry on with this plan" |
| `src/components/studio/import-strings.ts` (new) | Import screen text |
| `src/components/studio/strings.ts` (new) | Build Studio text, moved out of the component |
| `src/components/studio/StudioSteps.svelte` (new) | The three-step rail |
| `src/components/BuildStudio.svelte` | First choice, new layout for the three steps |
| `src/components/BuildPage.astro` (new, replaces `HandoffImportGate.astro`) | Reads the import setting and mounts the Studio |
| `src/content/docs/{,es/,ar/}build.mdx` | Shorter opening; the current text folds under "What you leave with" |
| `src/components/home/HomeBody.astro` | "I have a plan" card in all three languages |
| `scripts/e2e-check.mjs` | New browser checks |
| `spec/handoff/DECISIONS.md`, `spec/handoff/CHANGELOG.md` | D10 |

---

### Task 1: What a plan may bring in

**Files:** Create `src/lib/handoff/carry.ts`, `src/lib/handoff/carry.test.ts`. Modify `src/lib/build-session.ts`, `src/lib/build-session.test.ts`, `spec/handoff/DECISIONS.md`, `spec/handoff/CHANGELOG.md`.

**Produces:**

```ts
export interface LeftOut { title: string; status: ReconcileStatus }
export interface CarriedPlan {
  briefId: string;
  intent: { projectName: string; problem: string; goal: string; success: string };
  tools: string[];      // catalog names, never brief titles
  leftOut: LeftOut[];   // dependency and model_provider pieces that did not carry
}
export function carryPlan(handoff: Handoff, report: ReconciliationReport): CarriedPlan;
// build-session.ts: BuildSession gains
plan?: { briefId: string; leftOut: LeftOut[] } | null;
```

Mapping: `project.name` to `projectName`, `project.goal` to `problem`, `reasoning.why` to `goal`, `project.success_definition` to `success`. Missing fields become `''`.

A tool carries only when the policy and catalog both loaded, it has a catalog match, and its main status is `matched_eligible`, or it is `matched_advisory` or `matched_under_review` and acknowledged. `rule_conflict` never carries. References are not counted as left out.

- [ ] **Step 1: Write the failing tests** in `carry.test.ts`, using `spec/handoff/fixtures/` and the catalog stand-in from `reconcile.test.ts`

```ts
test('only eligible or acknowledged catalog tools carry', () => {
  const c = carryPlan(mixed, reportFor(mixed, new Set(['review-tool'])));
  assert.ok(c.tools.includes('review-tool'));
  for (const id of ['blocked-tool', 'unknown-tool', 'advisory-tool', 'closed-tool'])
    assert.ok(!c.tools.includes(id) && c.leftOut.some((l) => l.title === titleOf(id)), id);
  assert.ok(!c.leftOut.some((l) => l.title === 'A guide worth reading'));
});
test('no tools carry when the policy or the catalog did not load', () => {
  assert.deepEqual(carryPlan(mixed, noPolicy).tools, []);
  assert.deepEqual(carryPlan(mixed, noCatalog).tools, []);
});
test('notes, the written plan and open questions never carry', () => {
  const text = JSON.stringify(carryPlan(withMarkers, report).intent);
  for (const m of ['NOTE-MARK', 'PLAN-MARK', 'QUESTION-MARK', 'RULE-MARK']) assert.ok(!text.includes(m));
});
test('the name is one line and hidden direction characters are removed', () => {
  const c = carryPlan({ ...minimal, project: { name: 'A\n## B\u202E', goal: 'x\u2066y' } }, report);
  assert.equal(c.intent.projectName, 'A ## B');
  assert.equal(c.intent.problem, 'xy');
});
```

In `build-session.test.ts`: a session without `plan` loads with `plan: null`; malformed `plan` data becomes `null`; unknown statuses are dropped; `clearSession()` removes it.

- [ ] **Step 2: Run and see them fail:** `node --import tsx --test src/lib/handoff/carry.test.ts src/lib/build-session.test.ts`
- [ ] **Step 3: Implement** both. Remove control characters except newline, plus U+202A to U+202E and U+2066 to U+2069. Do not shorten text; the schema already limits it.
- [ ] **Step 4: Run and see them pass.** Expected: `fail 0`
- [ ] **Step 5: Add D10** (exact text above) and a changelog entry. Run `node spec/handoff/scripts/check.mjs`; expected: exit 0
- [ ] **Step 6: Commit** `Decide what a checked plan may bring into Build Studio`

### Task 2: The import screen, in three languages

**Files:** Create `src/components/studio/import-strings.ts`. Modify `src/components/HandoffImport.svelte`, `TRANSLATIONS.md`.

**Consumes:** `carryPlan`, `CarriedPlan`.
**Produces:** `HandoffImport` props `{ lang: Lang; oncarry: (plan: CarriedPlan) => void; onback: () => void }`.

- [ ] **Step 1:** Move the text into `import-strings.ts` as `Record<Lang, ImportStrings>`, so a missing translation is a type error. Include the "larger than 256 KB" message, now hardcoded. Add Spanish and Arabic, and list both in `TRANSLATIONS.md` as needing a fluent reader.
- [ ] **Step 2:** Reorder the result: a one-line summary, then pieces with the most serious first, then "Your goal, rules and open questions" folded. Every item shown today stays.
- [ ] **Step 3:** Each row states its outcome in words: "Will not carry over", "Left out until reviewed", "Needs your OK", "Carries over".
- [ ] **Step 4:** Replace the "comes next" line with the filled button "Carry on with this plan", which calls `oncarry(carryPlan(handoff, report))`. It stays available when pieces are blocked, because those are left behind. With the policy or catalog missing, say that only the words carry over.
- [ ] **Step 5: Run** `npm run check`; expected: 0 errors. **Commit** `Show the plan check in three languages and let it carry on`

### Task 3: One start, one path

**Files:** Create `src/components/BuildPage.astro`, `src/components/studio/strings.ts`, `src/components/studio/StudioSteps.svelte`. Delete `src/components/HandoffImportGate.astro`. Modify `BuildStudio.svelte`, the three `build.mdx` files, `HomeBody.astro`, `scripts/e2e-check.mjs`.

**Produces:** `BuildStudio` props `{ lang: Lang; planImport: boolean }`. `StudioSteps` props `{ step: 1 | 2 | 3; labels: [string, string, string]; disabled: boolean; onstep: (n: 1 | 2 | 3) => void }`, rendering `ol.steps > li > button` with `aria-current="step"`.

- [ ] **Step 1: Write the failing browser checks**
  - `/build/` at 390 x 844 shows "Start fresh" and "Bring a plan" above the bottom bar.
  - Loading `valid-mixed-statuses.json` and carrying on fills step 1, and text sent to an agent is all visible.
  - With a project already started, carrying on asks "Replace your current project?"; "Keep it" changes nothing in storage.
  - Reloading on step 2, and changing to `/es/build/`, both return to step 2 with the same text.
  - The "I have a plan" card on Home in all three languages opens the import choice through `#handoff-head`.
  - `?seed=` opens step 2 and `?gh=error` opens step 3, both without the first choice.
  - Exactly one filled button shows on each step.
- [ ] **Step 2: Build, run** `node scripts/e2e-check.mjs`, and see the new checks fail
- [ ] **Step 3: Implement**
  - Move the text table unchanged into `strings.ts`, then add new labels in three languages.
  - First choice: two cards. Skipped when a project is saved, or when the import setting is off.
  - Resume at the saved step (`movement`, where 4 means step 3).
  - "Start over" asks first, and also clears the plan.
  - Remove the Studio's own language buttons. The site's language menu does the same job, and work now survives the switch.
  - Step 1 shows the problem, what will be different, and the network. Examples, name and "why" fold. "Why" opens by itself when a plan filled it, so no agent-bound text is hidden.
  - Network choices read "AT Protocol", "Lightning", "Cashu" and "Not a social tool"; stored values do not change.
  - Fix the main button colour at its cause: scope `.nav button` to `.nav button:not(.primary)`.
  - `ghConnect()` returns to `location.pathname`. The server already accepts only local paths.
  - Move focus to the step heading on each step change.
  - Without JavaScript, a short line says the builder needs it and links to the guides.
- [ ] **Step 4: Rebuild, run again.** Expected: every check passes. **Commit** `Give the Build page one start and one path`

### Task 4: A shorter blueprint

**Files:** Modify `BuildStudio.svelte`, `studio/strings.ts`, `scripts/e2e-check.mjs`. Test: `src/lib/studio-stack.test.ts`.

- [ ] **Step 1: Write the failing checks**
  - Step 2 with three pieces shows 20 controls or fewer.
  - Status, advisories and conflicts are visible with every fold closed.
  - Pieces left out of a plan are listed on steps 2 and 3, and their titles appear in none of the generated files.
  - An under-review tool with a pinned commit shows no "License verified at commit" line, on the page or in the files.
- [ ] **Step 2: Run and see them fail**
- [ ] **Step 3: Implement**
  - Each piece shows its job, tool, status and reason. "Details and other options" holds how it fits, what it works with, the license record and the swaps.
  - "Add more, if you want to" groups the four optional tools, all closed: a method only you know, ready-made skills, catalog search, agent suggestions.
  - The left-out list sits above the pieces. The policy line says "every piece in this blueprint".
  - Add `hasVerifiedReceipt(item)` to `studio-stack.ts`: true only when `verification === 'verified'` and a commit is recorded. Use it on the page and in every generated file.
  - Update the two existing checks that use the skill form and swap list so they open the fold first.
- [ ] **Step 4: Run and see them pass. Commit** `Shorten the blueprint and keep every warning in view`

### Task 5: Taking it to your AI

**Files:** Modify `BuildStudio.svelte`, `studio/strings.ts`, `scripts/e2e-check.mjs`.

- [ ] **Step 1: Write the failing checks:** three choices (starter folder, GitHub, Goose) report which is selected through `aria-pressed`; with a policy match forced by a stubbed `/policy.json`, no download, copy, GitHub or Goose control exists.
- [ ] **Step 2: Implement:** three choice cards, the filled button for the chosen one, "Copy the instructions for your AI" beside it, and "See what's inside" for the files. Goose's explanation of what will happen stays open.
- [ ] **Step 3: Run and see them pass. Commit** `Make the last step one clear choice`

### Task 6: Prove it and hand it over

- [ ] **Step 1:** Update `RECIPE.md` (Build Studio row: add `carry.test.ts` to its proof, and the same test to `gate.ps1`), `DESIGN.md`, `CHANGELOG.md` and `TRANSLATIONS.md`.
- [ ] **Step 2:** Run `gate.ps1`, `gate.ps1 -SelfTest`, `npm run test:e2e`, `npm run a11y` and `npm run audit:mobile`. Expected: all exit 0.
- [ ] **Step 3:** Repeat the measurements in "What is wrong today" at 390 and 1280 wide, light and dark, in three languages, and record them beside the targets.
- [ ] **Step 4:** Compare each generated file with the live site's for the same project. Expected: identical, apart from the license fix.
- [ ] **Step 5:** Fresh review of the whole branch, then a draft pull request with pictures. Martin reviews and decides on merging.

## Not in this stage

- The Hosting cost estimator and Model Compass pages, which stay as they are under Build.
- Links from the workbench to WeCan, which belong to the last stage.
- Adding reading, data or open questions from a plan to the generated spec.

## Undoing it

The page holds no server data. Reverting the merge restores today's page, and saved projects still open because the new session field is optional. Turning `PUBLIC_HANDOFF_IMPORT` off removes only the "Bring a plan" choice.
