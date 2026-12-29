# The link between WeCan and the Workbench: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A builder moves a plan from the Workbench to WeCan with one click, and always has a clear way back.

**Architecture:** The Workbench compresses the plan into the part of WeCan's address after `#`, which browsers do not send to servers. WeCan's Build page takes it out of the address before anything else runs, then gives it to the import screen that already checks plan files. Links back carry nothing about the plan.

**Tech Stack:** WeCan: Astro 7, Svelte islands, node:test, Playwright. Workbench: plain HTML, CSS and JavaScript, no dependencies. Both: the browser's own `CompressionStream` and `DecompressionStream`.

**Spec:** `docs/superpowers/specs/2026-12-27-one-voice-and-workbench-link-design.md`, Part 2.

**Status:** approved by Martin on 2026-12-28, with the three suggestions. Tasks 1 to 3 are on the local branch `feature/plan-link`.

## What changes for a builder

| Moment | Today | After |
|---|---|---|
| Plan finished at the Workbench | Save a file, find WeCan, find the file, open it | Press "Check this plan at WeCan" |
| Arriving at WeCan | An empty file picker | The plan, already checked, with a result for each piece |
| WeCan blocks a piece, or does not know it | Nowhere to go | "Find another at the Workbench" |
| A reasoning question is still open | Listed, nowhere to go | "Think this through at the Workbench" |
| Knowing where you are | Nothing shows it | Both sites show the same three steps |
| Finding the other site | One link at each end | Links where people need them, and in both footers |

The three steps, in the same words on both sites:

`Learn and plan at the Workbench` → `Check and blueprint at WeCan` → `Build with your agent`

## What I checked, 2026-12-28

- **Size.** The contract's four valid sample plans become 370 to 1,579 characters when compressed. Links can hold far more.
- **Nothing sends the plan.** I opened the live Build page with a marker after the `#` and recorded 47 requests, including Cloudflare's visitor counter and our security reports. None contained the marker.
- **The browser's history keeps it.** I tested Chromium with a page that cleaned its address at once. The marker was still in the browser's history, session and cache files. A website cannot remove it. If someone has history sync turned on, their browser may copy it to their browser account. The approved design says this about notes only; it is true of the whole plan. Firefox and Safari are not tested.
- **The Workbench is published by hand** with `npm run deploy`. It has no automatic checks on GitHub.

## Found while building, 2026-12-28

The two libraries hardly overlap. All six of the Workbench's ready-made starting points were
checked with every piece they suggest. They make 44 suggestions of something to build on, which are 34
different pieces, because some appear in more than one. None carries over at once. One would carry after
the builder ticks its box; the other 33 are not in WeCan's Catalog. Across the Workbench's
whole library (2,063 items), 1,551 would count as something to build on: 5 carry at once,
25 need a tick, 8 are blocked and 1,513 are unknown to WeCan. The link works, but most plans will
arrive with only their words. Closing that gap is its own piece of work, and Martin decides when.

## Decisions for Martin

1. **The history problem.** The plan's name, goal, reasons and pieces would stay in the builder's own browser history.
   - **A. Use the link and say so (suggested).** One plain line above the button, with "Save as a file" beside it for anyone who wants no trace. Notes never go in a link.
   - **B. Pass the plan between the pages without an address.** WeCan would load a small hidden page from the Workbench and read the plan from there. It should leave no history entry, but both sites would have to loosen a security setting that stops other pages from embedding them. It is not tested and is more work.
   - **C. Keep files only**, and add just the links and the three steps.
2. **Which WeCan page the link opens.** *Suggested: the English Build page,* because the Workbench is in English. Spanish and Arabic readers can still open a file on their own page.
3. **Workbench wording.** Its README says "no coding background required", its start page says "You do not need to read or write code", and its brief for the agent says "I do not read or write code". You asked for that framing to go. *Suggested: replace it in Task 5, with the words shown there.*

The rest of this plan assumes 1A, 2 and 3 as suggested.

## Not in this plan

- The three statements and the short version on Home. That is its own pull request.
- The Workbench's place in the BuilderOS canon. That needs Martin's approval of the words.
- A return file from WeCan to the Workbench. The design holds it until people have used these links.

## Global Constraints

- No new dependency, server call, AI call, login or tracking on either site.
- Nothing may connect a builder to Meta, OpenAI, xAI or X.
- The plan format `aiw.handoff/1.0` does not change. The file route stays and keeps working.
- A plan from a link is treated like a file from a stranger: the same parser, limits and policy check, and nothing carries until the builder presses "Carry on with this plan". Saved work is never replaced without asking.
- Link form: `https://wecanjustbuildthings.dev/build/#plan=1.<data>`. `<data>` is the plan's JSON as UTF-8, compressed with `deflate-raw`, then base64url with no padding. `1` is the version of the link form.
- `<data>` is at most 16,000 characters. Unpacked, it is at most 262,144 bytes, counted while unpacking, so a small link cannot expand without limit.
- A link never holds notes or the written plan (`source_brief_markdown`).
- Links back to the Workbench are fixed addresses. They never include a piece, a name or an id from the plan.
- `PUBLIC_HANDOFF_IMPORT` still controls the whole feature. When it is off, the address is still cleaned and the plan is ignored.
- Plain English. New Spanish and Arabic text is listed in `TRANSLATIONS.md` as waiting for a fluent reader. Workbench links in those languages say it is in English.
- Workbench rules: one filled button per view, colours and sizes only in `tokens.css`, checked at 1280, 768 and 390 px, with text at 200% and in dark mode.

## Review Focus

1. **A cut-off link** (a chat app shortened it): a plain message and the file picker, never a blank page. Task 2.
2. **A returning builder with a saved project:** their project is untouched, and WeCan asks before replacing it. Task 3.
3. **A link someone else made:** the screen says to carry on only if the plan is yours, and nothing carries before that. Task 3.
4. **The Back button, a reload, or a second link in the same tab:** Back returns to the Workbench; a reload shows Build with no error; the second plan replaces the first on screen. Task 3.
5. **A browser without `deflate-raw`:** the Workbench offers the file, and WeCan says to use the file. Tasks 2 and 4.

---

## Pull request 1, WeCan: read a plan from a link

It ships first. Nothing visible changes until the Workbench has its button.

### Task 1: Write the rule into the contract

**Files:**
- Modify: `spec/handoff/DECISIONS.md` (add D11), `spec/handoff/CHANGELOG.md`, `spec/handoff/README.md`, `spec/handoff/scripts/check.mjs`
- Create: `spec/handoff/fixtures/links.json`

**Interfaces:**
- Produces: `links.json`, shaped `{ "links": [{ "name", "data", "ok", "same_as"?, "reason"? }] }`. `data` is everything after `#plan=`. `same_as` names a plan fixture. `reason` is `unreadable`, `too_big` or `version`.

- [ ] **Step 1:** Add D11, "A plan may travel in a link". It states the link form, both size limits, the no-notes rule, that the link stays in browser history, and that the producer must say so before the click.
- [ ] **Step 2:** Create `links.json` with: `from-workbench-board` (ok), `minimal` (ok), `cut-off` (the first with its last 40 characters removed; `unreadable`), `not-base64` (`1.%%%`; `unreadable`), `expands-too-far` (262,145 spaces, compressed; `too_big`), `too-long` (16,001 characters; `too_big`), `unknown-version` (starts `2.`; `version`).
- [ ] **Step 3:** Make `check.mjs` decode each entry with `node:zlib` and compare it with `ok`, `same_as` and `reason`.
- [ ] **Step 4:** Run `node spec/handoff/scripts/check.mjs`. Expected: `OK`, naming both the plan fixtures and 7 links. Change one character in a valid link and run it again. Expected: it fails and names that link. Undo the change.
- [ ] **Step 5:** Commit: `Let a plan travel in a link (contract D11)`

### Task 2: Unpack a link safely

**Files:**
- Create: `src/lib/handoff/link.ts`
- Test: `src/lib/handoff/link.test.ts`; add it to `handoff:test` in `package.json`

**Interfaces:**
- Produces:
  - `LINK_LIMITS = { maxChars: 16_000, maxBytes: 262_144 }`
  - `type LinkProblem = 'unreadable' | 'too_big' | 'version' | 'unsupported'`
  - `readPlanLink(data: string): Promise<{ ok: true; text: string } | { ok: false; problem: LinkProblem }>`

- [ ] **Step 1: Write the failing tests**

```ts
for (const l of links) test(`link: ${l.name}`, async () => {
  const r = await readPlanLink(l.data);
  assert.equal(r.ok, l.ok);
  if (r.ok) assert.deepEqual(JSON.parse(r.text), fixture(l.same_as));
  else assert.equal(r.problem, l.reason);
});
test('a browser without deflate-raw says so', async () => {
  // DecompressionStream is replaced by one that throws TypeError, then restored
  assert.deepEqual(await readPlanLink(valid), { ok: false, problem: 'unsupported' });
});
test('a link that expands too far is stopped early', async () => {
  // 50 MB of spaces, compressed, which is over 16,000 characters: call the inner
  // unpack step directly and assert it read no more than maxBytes plus one chunk
});
```

- [ ] **Step 2:** Run `npm run handoff:test`. Expected: FAIL, `link.ts` not found.
- [ ] **Step 3:** Write `readPlanLink`. Check the length first, then the version, then decode. Read the stream chunk by chunk and cancel it once the total passes `maxBytes`. Decode with `new TextDecoder('utf-8', { fatal: true })`. It never throws. It does not check the plan itself; `parseHandoff` does that.
- [ ] **Step 4:** Run `npm run handoff:test`. Expected: PASS.
- [ ] **Step 5:** Commit: `Unpack a plan from a link, with limits`

### Task 3: Open the plan on the Build page

**Files:**
- Modify: `src/components/BuildPage.astro`, `src/components/BuildStudio.svelte` (`openFromHash`), `src/components/HandoffImport.svelte`, `src/components/studio/import-strings.ts`, `docs/HANDOFF.md`, `TRANSLATIONS.md`, `CHANGELOG.md`
- Test: `scripts/e2e-check.mjs`

**Interfaces:**
- Consumes: `readPlanLink` (Task 2).
- Produces: `HandoffImport` takes a new optional prop `linked: string | null`, the data after `#plan=`.

- [ ] **Step 1: Write the failing browser tests**, for `/build/`, `/es/build/` and `/ar/build/` where the text differs:
  - A valid link shows the results with no click. The address is then `/build/` with nothing after it.
  - No request's address, headers or body contains the link data.
  - `cut-off` shows the plain message and the file picker.
  - With a saved project, "Carry on" asks first. Choosing not to replace leaves the saved project exactly as it was.
  - Before "Carry on", saved data is unchanged.
  - Going to a second link in the same tab shows the second plan. Reload shows Build with no error. Back returns to the page before.
  - With the setting off, Build opens at step 1 and the address is cleaned.
- [ ] **Step 2:** Run `npm run build`, then `npm run test:e2e`. Expected: the new tests FAIL and the old ones pass.
- [ ] **Step 3:** In `BuildPage.astro`, add an inline script as the page's first. If the address starts with `#plan=`, it stores the data in `window.__wcbPlanLink` and calls `history.replaceState` straight away. It stores nothing when the setting is off or the data is over 16,000 characters; when it is too long it stores `'too_big'`.
- [ ] **Step 4:** In `BuildStudio.svelte`, take `window.__wcbPlanLink` once, delete it, open the plan view and pass it as `linked`. Do the same for a `#plan=` address in `openFromHash`, which already listens for changes.
- [ ] **Step 5:** In `HandoffImport.svelte`, move the part of `onFile` after the size check into `readText(text: string)`. Both the file and the link use it.
- [ ] **Step 6:** Add these strings in three languages. English:
  - `fromLink`: "This plan came in a link. Carry on only if it is yours, or you trust who sent it."
  - `linkRefused`: "The plan in this link could not be read"
  - `linkHelp`: "The link may have been cut short. Go back to the Workbench and try again, or save the plan as a file and open it here."
  - `linkOldBrowser`: "This browser cannot open a plan from a link. Save it as a file at the Workbench, then open the file here."
- [ ] **Step 7:** Run `npm run test:e2e`, `npm run a11y` and `gate.ps1`, one after another. Expected: all pass.
- [ ] **Step 8:** Commit: `Open a plan from a Workbench link`

Then: draft pull request, Martin's review, merge, and check the live site with a real link before starting pull request 2.

---

## Pull request 2, Workbench: the button

This is in the `ai-research-workbench` repository. It is published only after pull request 1 is live.

### Task 4: "Check this plan at WeCan"

**Files:**
- Create: `public/js/handoff-link.js`
- Modify: `public/js/build.js` (`take`, `handoffSheet`), `scripts/validate-handoff.mjs`, `docs/HANDOFF.md`, `README.md`
- Copy from WeCan, unedited: `spec/handoff/`

**Interfaces:**
- Produces: `planLink(h): Promise<string | null>`. It gives the full address, or `null` when the plan has notes, is too long, or the browser cannot compress it. It leaves out `source_brief_markdown`.

- [ ] **Step 1: Write the failing checks** in `validate-handoff.mjs`: a plan made from a real starting point goes into a link and comes back the same, apart from the written plan; a plan with notes gives `null`; a plan over 16,000 characters gives `null`; the address starts with `https://wecanjustbuildthings.dev/build/#plan=1.`
- [ ] **Step 2:** Run `npm run check`. Expected: FAIL, `handoff-link.js` not found.
- [ ] **Step 3:** Write `planLink`.
- [ ] **Step 4:** Run `npm run check`. Expected: PASS.
- [ ] **Step 5:** Change the screens:
  - On "Take it with you", the button reads "Check this plan at WeCan" and opens the sheet.
  - In the sheet, the filled button is "Check this plan at WeCan" and opens WeCan in the same tab. "Save as a file" sits beside it.
  - Above the buttons: "Your plan travels inside the link. It is not uploaded, but the link stays in this browser's history. To leave no trace there, save a file instead."
  - When notes are ticked, or `planLink` gives `null`, "Save as a file" becomes the only filled button, with the reason: "Notes only travel in a file." or "This plan is too big for a link, or this browser cannot make one."
- [ ] **Step 6:** Check by hand in a real browser at the three sizes, at 200% text and in dark mode. Press the button and confirm the live WeCan page shows the same pieces.
- [ ] **Step 7:** Commit: `Send a plan to WeCan in one click`

### Task 5: The three steps, the links and the wording

**Files:**
- Modify: `public/js/build.js`, `public/js/start.js`, `public/index.html`, `public/app.css`, `README.md`

- [ ] **Step 1:** Show the three steps above the Build steps as an ordered list, with "Learn and plan at the Workbench" marked `aria-current="step"`. The WeCan step links to `https://wecanjustbuildthings.dev/build/`.
- [ ] **Step 2:** Add a WeCan link on Start and in a small footer: "Check and blueprint your plan at WeCan".
- [ ] **Step 3:** Update the privacy text on Start: "Your builds, notes and answers are stored only in this browser. They leave it only when you save a file or send a plan to WeCan."
- [ ] **Step 4:** Replace the wording:

| Where | Now | New |
|---|---|---|
| README, first line | "for people who build with AI by directing it—no coding background required" | "for people who build by directing AI agents, as the architect and staff engineer" |
| Start | "You do not need to read or write code." AI does that. | "You are the architect and staff engineer." Your agents write the code. |
| Agent brief | "I do not read or write code, so the code is yours to write, run, test and explain." | "The code is yours to write, run, test and explain. I review the results and make the decisions." |
| Agent brief | "Tell me how I can check each result myself without reading code." | "Show me how I can check each result myself." |
| README tip | "Tip for non-developers" | "Tip" |

- [ ] **Step 5:** Run `npm run check` and repeat the browser checks from Task 4, Step 6.
- [ ] **Step 6:** Commit: `Show the path to WeCan, and speak to the builder as the architect`

Then: draft pull request, Martin's review, merge. Publishing needs Martin's separate yes, because it is done by hand.

---

## Pull request 3, WeCan: the way back

### Task 6: Links back and the three steps

**Files:**
- Create: `src/components/WorkbenchPath.astro`, `src/lib/workbench.ts`
- Modify: `src/components/BuildPage.astro`, `src/components/HandoffImport.svelte`, `src/components/studio/import-strings.ts`, `src/components/studio/strings.ts`, `src/components/home/strings.ts`, `src/components/home/HomeBody.astro`, `src/components/overrides/Footer.astro`, `src/lib/learn-path.ts`, `TRANSLATIONS.md`, `CHANGELOG.md`
- Test: `scripts/e2e-check.mjs`

**Interfaces:**
- Produces: `WORKBENCH = { home, pieces, reasoning }`: `https://fire.wecanjustbuildthings.dev/`, then the same with `#build/pieces` and `#build/take`. Every Workbench link in the repository uses it.

- [ ] **Step 1: Write the failing browser tests:**
  - A blocked piece and an unknown piece each show "Find another at the Workbench", going to `WORKBENCH.pieces`. A piece that carries shows no such link.
  - An open reasoning question shows one "Think this through at the Workbench", going to `WORKBENCH.reasoning`.
  - No Workbench link on the page contains a title, id or address from the plan.
  - Build shows the three steps in all three languages, with the second marked as current.
  - Home's main button is still on the first screen at 390 px.
- [ ] **Step 2:** Run `npm run test:e2e`. Expected: the new tests FAIL.
- [ ] **Step 3:** Build the links and the three steps. Add "Still deciding? Plan it at the Workbench" to Build's first choice, move Home's Workbench link up beside its three starting points, and add the Workbench to the footer.
- [ ] **Step 4:** Run `npm run test:e2e`, `npm run a11y`, `npm run audit:mobile` and `gate.ps1`, one after another. Expected: all pass.
- [ ] **Step 5:** Commit: `Link WeCan back to the Workbench`

## When it is finished

One person can start at the Workbench, press one button, see every piece checked at WeCan, go back to replace a blocked piece, and return with the new plan, without saving a file. I test that whole trip on the two live sites, on a computer and at phone size, and record every request to confirm the plan is in none of them.

## If something goes wrong

- WeCan: undo the pull request. No saved data changes shape.
- Workbench: publish the version before it. The file route works throughout.
