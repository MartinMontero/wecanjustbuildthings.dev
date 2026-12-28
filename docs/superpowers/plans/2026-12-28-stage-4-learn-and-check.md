# Sister-site redesign, Stage 4 (Learn and Check) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Learn gives a builder one clear order to learn in and always a next step, and Check never calls a tool clean when it depends on a banned company.

**Architecture:** Pages keep their addresses. One new module lists the Learn path; the Learn landing page, the side menu and the "next" button all read it. Check gains a small lookup file built from the dependency record in `data/catalog-dependencies.json` and the removed list in `scripts/lib/removed.ts`.

**Tech Stack:** Astro 7, Starlight, Svelte islands, plain CSS on `src/styles/tokens.css`, node:test, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-26-sister-site-redesign-design.md`, with Martin's direction of 2026-12-27 in `docs/superpowers/specs/2026-12-27-one-voice-and-workbench-link-design.md`

**Status:** approved by Martin, 2026-12-28. Tasks 1 and 2 are https://github.com/MartinMontero/wecanjustbuildthings.dev/pull/98. Tasks 3 to 5 are on the local branch `redesign/learn-path`.

**Changed while building:** the plan had step 4 lead to `/build/` and also had "next" pass through all five steps. Build has no "next", so step 4 offers Build beside the next page and step 5 ends there. The next button is `src/components/learn/LearnNext.astro`, shown by the footer, instead of a Pagination override. PIE pages keep their own reading order. The landing page drops the old "How you'll actually use it" list, which step 1's "How it works" already covers.

## What is wrong today

Checked on the live site on 2026-12-28.

| What | Today | Target |
|---|---|---|
| Check on `crewai` and `langchain-openai` | Both "clean" | Blocked, with the reason |
| Check on a tool we know nothing about | "Clean" | "Not on our blocklist. We have not checked what it needs." |
| Goose install command in the Quickstart and the Goose guide, all three languages | Page not found (404) | The command in Goose's own README |
| Opening Learn | "What this is", 4.5 phone screens, no list of what you can learn | A landing page with a path, main button on the first phone screen |
| Learn menu on a computer | 23 links in 7 groups | 5 steps, with the rest under "Reference" |
| End of a Learn page | Policies, Privacy, Contribute | One next step |
| Links from Learn to the Workbench | None | Where thinking and planning are taught |
| "without having to already be a developer", "You don't have to become a developer" | On the first Learn page | Gone; the builder is the architect who directs the agents |

## Decisions for Martin

1. **Fix the two faults first?** Check's wrong "clean" and the dead install command mislead people now. *Suggested: yes, as their own small pull request (Tasks 1 and 2), before the redesign.*
2. **The path.** *Suggested:* 1 Know what you are directing, 2 Decide what is worth building, 3 Set up your agent, 4 Build with it, 5 Keep it accountable. Existing pages fill every step.
3. **The six PIE Cookbook pages** tell the same story as Build in cooking terms. *Suggested: keep every page and address, and move them to "Reference" with their credit to PIE PDX.*

## Approaches considered

1. **A path over the pages we have (chosen).** Gives order without losing anything or breaking a link.
2. **Rewrite Learn as a course.** Better in the long run, but it overlaps the Workbench, which already teaches.
3. **Tidy the menu only.** Quick, but Learn would still open on an essay.

## Global Constraints

- Every current address keeps working. No page is deleted.
- Nothing may connect a builder to Meta, OpenAI, xAI or X. No new runtime dependencies or AI calls.
- What someone pastes into Check stays on their device. Only package names go out, and only when license lookup is on.
- "Clean" appears only for tools checked all the way down. Every other result says what was not checked.
- No "no code", "non-developer" or "no degree needed" framing. Plain language, no slogans.
- Commands shown to readers are copied from the project's own current documentation.
- Colours, sizes and spacing come from tokens. Logical CSS properties. Touch targets at least 44px for main actions.
- English, Spanish and Arabic menus and labels change in the same commit. No fluent reader has checked the Spanish or Arabic yet, and every pull request says so.
- Nothing merges to `main` without Martin's approval.

## Review Focus

- The dependency lookup fails to load: Check still runs the name check and says the deeper check did not happen. (Task 1)
- A name that exists in two languages (`xdk` in Python and Ruby): each gets its own answer. (Task 1)
- A pasted `package.json` with 200 packages: results stay readable, blocked ones first. (Task 5)
- An old bookmark to any Learn page: it opens, shows where it sits in the path, and offers the next step. (Task 3)
- Arabic: the path numbers and the "next" arrow follow right-to-left order. (Task 4)

## Files

| File | Job |
|---|---|
| `src/lib/check-verdict.ts` (new) | Turns a name into blocked, needs a banned package, clean, or not checked |
| `src/pages/check-index.json.ts` (new) | The lookup Check loads, built with the site |
| `src/components/PolicyChecker.svelte` | New answers and layout |
| `src/lib/learn-path.ts` (new) | The five steps, their pages and what comes next |
| `src/components/learn/LearnPath.astro` (new) | The landing page's path |
| `src/components/overrides/Pagination.astro` | The "next" button |
| `src/content/docs/{,es/,ar/}start/index.mdx` | The Learn landing page |
| `src/content/docs/{,es/,ar/}start/quickstart.mdx`, `guides/get-started-with-goose.mdx` | Working install command |
| `astro.config.mjs` | Learn menu order |
| `scripts/e2e-check.mjs` | New browser checks |

---

### Task 1: Check tells the truth about what a tool needs

**Produces:** `type Verdict = { kind: 'blocked' | 'requires' | 'clean' | 'unchecked'; org?: string; via?: string; depth?: 'direct' | 'none' }` and `verdict(dep: { name: string; ecosystem: Ecosystem }, orgs: ExcludedOrg[], index: CheckIndex | null): Verdict`, where `CheckIndex = Record<string, { depth: 'all' | 'direct' | 'none'; requires?: string }>` is keyed `ecosystem:name`. A record of depth `partial` is stored as `none`.

- [ ] Write failing tests in `src/lib/check-verdict.test.ts`: `openai` py is `blocked`; `crewai` py is `requires` via `openai`; `langchain-openai` py is `requires`; a tool with depth `all` and no match is `clean`; depth `direct` or `none` is `unchecked`; an unknown name is `unchecked`; a `null` index gives `unchecked`, never `clean`.
- [ ] Run `node --import tsx --test src/lib/check-verdict.test.ts`. Expected: FAIL, module not found.
- [ ] Implement `verdict` with `matchDependency` first, then the index. Build the index from the dependency record and the removed tools that require OpenAI code. `langchain-openai` is not a Catalog tool, so add any package seen in a record's `requires` whose own name joins a banned company's package name with a hyphen, and test that `openai-like-name` alone is not blocked.
- [ ] Show the four answers in `PolicyChecker.svelte` in all three languages. The summary says "Clean" only when every row is clean.
- [ ] Browser check: paste `crewai py`, `zod js` and `made-up-name js`; see "needs openai", an honest answer for `zod` matching its record, and "not checked".
- [ ] Run `npm test` and the browser check. Expected: PASS. Commit.

### Task 2: The install command works

- [ ] Write a failing browser check: no page contains `block.github.io/goose/install.sh`.
- [ ] Replace it in the six files with the command from `github.com/aaif-goose/goose` README, read again on the day, and point the links to `goose-docs.ai`.
- [ ] Request the new address and confirm it answers 200. Run the check. Expected: PASS. Commit.

### Task 3: One path, one next step

**Produces:** `LEARN_PATH: Step[]` with `{ id, title: Record<Lang, string>, why: Record<Lang, string>, pages: string[] }`, and `nextInPath(pathname: string): { href: string; title: string } | null`.

| Step | Pages |
|---|---|
| 1. Know what you are directing | `/start/how-it-works/`, `/start/vs-harness/` |
| 2. Decide what is worth building | `/method/`, `/method/ten-questions/`, then the Workbench |
| 3. Set up your agent | `/guides/get-started-with-goose/`, `/guides/connect-github/` |
| 4. Build with it | `/start/quickstart/`, `/guides/knowledge-to-skills/`, then `/build/` |
| 5. Keep it accountable | `/policies/`, `/policies/enforcement/`, `/policies/supply-chain-security/` |

Reference holds PIE, recipes, privacy, security, contribute and about.

- [ ] Write failing tests in `src/lib/learn-path.test.ts`: every Learn page is in exactly one step or in Reference; every listed page exists in all three languages; the last page of step 4 leads to `/build/`; Spanish and Arabic addresses keep their prefix.
- [ ] Implement it, set the menu order in `astro.config.mjs`, and add the "next" button.
- [ ] Browser check: following "next" from step 1 passes through all five steps. Run it. Expected: PASS. Commit.

### Task 4: Learn opens on the path

- [ ] Write failing browser checks at 390 x 844: the "Start with step 1" button is on the first screen; five steps are listed; the page is at most 2.5 screens; there are no sideways scrollbars in any language.
- [ ] Rewrite `/start/`: one opening paragraph from the statements Martin approved, the path, then the Workbench link ("Think it through at the Workbench", marked as English in Spanish and Arabic). The current page's explanation moves into "What this is", opened on demand.
- [ ] Remove the developer framing from the Learn pages. Expected: a search of Learn for "developer" finds only uses that mean people who write tools.
- [ ] Run the checks. Expected: PASS. Commit.

### Task 5: Check gets the new layout

- [ ] Write failing browser checks: box and button both on the first phone screen; blocked rows first; every blocked row offers "Find another in the Catalog"; focus moves to the result.
- [ ] Say when a clean package was first made by an excluded company, such as React, as the Catalog does.
- [ ] Rebuild the layout with the Catalog's cards and labels. Put language and license lookup under "Options".
- [ ] Run the checks. Expected: PASS. Commit.

## Before calling it done

- [ ] `gate.ps1` and `gate.ps1 -SelfTest`, then `node scripts/e2e-check.mjs`, `npm run a11y` and `npm run audit:mobile`, one after another. Expected: all pass.
- [ ] Look at Learn and Check in all three languages, on a phone and a computer, in light and dark.
- [ ] Show Martin the preview before anything is pushed.
