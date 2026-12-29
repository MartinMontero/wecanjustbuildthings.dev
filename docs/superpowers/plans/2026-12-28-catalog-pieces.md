# Catalog Pieces Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Every tool the Workbench's six starting points suggest can carry over into WeCan, and none of them needs, or by default connects to, Meta, OpenAI, xAI or X.

**Architecture:** Close the gap from both ends. WeCan adds the pieces that pass its policy. The Workbench stops suggesting the ones that do not, and suggests tools WeCan already knows in their place. A short list in the shared contract names the starting points' pieces, and each site has a test against it, so the two cannot drift apart again.

**Tech Stack:** the existing Catalog generator (`scripts/build-catalog.ts`), enforcement engine and handoff code; plain JavaScript and JSON at the Workbench. No new dependency.

**Spec:** `docs/superpowers/specs/2026-12-27-one-voice-and-workbench-link-design.md`. Follows `docs/superpowers/plans/2026-12-28-workbench-link.md`.

## What I found, 2026-12-28

The starting points make 44 suggestions of something to build on: 34 different pieces, 28 tools and 6 models. An earlier report called these "44 pieces", which counted repeats. I read each repository's licence and package files, and searched some of their code. That was a first look, not the full check in Task 2.

| Result | Pieces |
|---|---|
| **Already in the Catalog (1)** | Goose |
| **Look suitable to add (9)** | llama.cpp, llmfit, newmean-pii, operational-ontology, lot-map, GraphHopper, Agency 26 reference app, `addyosmani/agent-skills`, `mattpocock/skills` |
| **Can be set to use OpenAI, so each needs a lockdown recipe first (6)** | llm-wiki-v2, NVIDIA OpenShell (also collects anonymous usage data), Octop, OpenBot, Jevbox, Unsloth |
| **Require OpenAI's own package (4)** | Strix, hallbayes, MiniMind, GBrain |
| **Tied to Meta (2)** | CuriosityXR is an app in Meta's own store. God's Eye View requires `mapillary-js`; Mapillary's terms say Meta Platforms Ireland provides it. It also has an OpenAI voice feature. |
| **Licence forbids commercial use (1)** | MASt3R-SLAM (CC BY-NC-SA 4.0) |
| **A service or website with no open licence we could confirm, so nothing to install (5)** | Polycam, SkyeBrowse, PartyRock, citycore.dev, Primer |
| **Models, not tools (6)** | Gemma 3 270M, Qwen3.6-27B, Apertus, SmolDocling, Mistral Large 4, DeepSeek-V4 |

Two more facts:

- **Our blocklist has a gap.** It does not name Mapillary, or `meta.com`, where CuriosityXR lives. WeCan would call both pieces "not in the Catalog" instead of blocked.
- **The Workbench's library links to the banned companies.** At least 11 items have a Meta or OpenAI address, beside God's Eye View. Opening one of those links connects the reader to that company.

## What a builder gets

| Starting point | Tools that can carry now | After this plan |
|---|---|---|
| Use AI privately | 0 | 5: Ollama, llamafile, llama.cpp, llmfit, newmean-pii |
| Ask my documents | 0 | 3: llm-wiki-v2, ruVector, operational-ontology |
| Hand off a task | 1 (Goose) | 6: Goose, Agent-Gate, newmean-pii, lot-map and the two skills collections |
| Map my neighbourhood | 0 | 2: GraphHopper, Agency 26 reference app |
| Teach with AI | 0 | None needed: only things to read or use |
| Check an AI | 0 | None needed: only things to read or use |

That is 15 different tools, 10 of them new to the Catalog. Most will still need the builder's tick, because WeCan asks for one when it could not read everything a tool depends on.

## Decisions for Martin

1. **Unsuitable pieces.** *Suggested: take the 7 that require OpenAI's package, are tied to Meta or forbid commercial use out of the starting points.* Adding them would break the policy.
2. **Tools that need a recipe.** *Suggested: write one recipe now, for llm-wiki-v2,* because "Ask my documents" has no other tool like it. The other five leave the starting points until each has a recipe.
3. **The two skills collections.** They are text files and connect to nothing themselves, but they include set-up steps for several agents, OpenAI's Codex among them. *Suggested: add them, with a plain note saying so.*
4. **Workbench library items at Meta's and OpenAI's own addresses.** *Suggested: remove them and God's Eye View from the library in the same Workbench change,* under your rule of no contact. I would show you the full list first, because other items may link there less directly.

The rest of this plan assumes these suggestions.

## Not in this plan

- **The six models.** The Catalog holds tools and datasets, not models, so a chosen model will still show as "not in the Catalog". WeCan has a separate list of models on its Models page. Linking the two needs its own small design, and your answer on running Meta-made or OpenAI-made models locally.
- **The rest of the Workbench's library.** About 1,500 other tools and models stay unknown to WeCan.
- Recipes for OpenShell, Octop, OpenBot, Jevbox and Unsloth.

## Global Constraints

- Nothing may connect a builder to Meta, OpenAI, xAI or X. AI tools that can use OpenAI stay out until they have a lockdown recipe.
- A licence, version or owner is read from the primary source and never guessed. `verified` needs a valid SPDX id and a commit. If a fact is unclear, stop and ask.
- Matching rules do not get looser: address first, then exact name. No fuzzy matching.
- `operational_advisory` and the i18n and security gates are not weakened. New checks are additions.
- Never run a full Catalog rebuild. Use `--add`, which leaves existing entries alone.
- A new recipe ships only after it has been tested against the real tool. Downloading or installing that tool needs Martin's yes.
- Descriptions are plain English, written from what the tool's own page says.
- `spec/handoff/` is edited here and copied to the Workbench unedited. The plan format `aiw.handoff/1.0` does not change.
- Publishing the Workbench needs Martin's separate yes.

## Review Focus

1. A tool passes on its package files but calls OpenAI in its source: it must be caught before it is added (Task 2, Step 1).
2. A builder opens an older plan that includes God's Eye View or CuriosityXR: both must show as blocked, not unknown (Task 1).
3. The Workbench links to one release page and the Catalog to the repository, as with llama.cpp: the piece must still match (Tasks 3 and 5).
4. Someone edits a starting point later and adds an unknown tool: a check must fail at the Workbench (Task 5).
5. A full rebuild in the future must not lose the new entries (Task 2).

---

## Pull request 1, WeCan: blocklist and new entries

### Task 1: Block Mapillary and Meta's own site

**Files:**
- Modify: `enforcement/excluded-organizations.yaml`, `enforcement/excluded-provider-signals.yaml`
- Test: `enforcement/tests/matcher.test.ts`, `src/lib/handoff/reconcile.test.ts`

**Interfaces:**
- Produces: GitHub owner `mapillary`, npm package `mapillary-js` and the hosts below, all under the existing `meta` key.

- [ ] **Step 1: Write the failing tests.**
  - `matchGitHubOwner('mapillary', orgs)?.org_key` is `'meta'`; `isExcluded(ref('mapillary-js', 'js'), orgs)` is `true`.
  - `reconcile` on a piece at `https://www.meta.com/experiences/x/` returns status `blocked` with `blocked.by === 'endpoint'`. The same for `https://www.mapillary.com/app`.
  - A piece at `https://metabase.com/` is not blocked.
- [ ] **Step 2:** Run `node --import tsx --test enforcement/tests/matcher.test.ts src/lib/handoff/reconcile.test.ts`. Expected: the new blocking tests FAIL.
- [ ] **Step 3:** Add the names, with a comment giving the source (Mapillary's terms, read 2026-12-28) and the date. Add the hosts `meta.com`, `mapillary.com`, and the API host named in Mapillary's own developer documentation.
- [ ] **Step 4:** Run the tests again, then `npm run enforce`. Expected: both pass. If `enforce` now flags an existing entry, stop and show Martin.
- [ ] **Step 5:** Commit: `Block Mapillary and Meta's own site`

### Task 2: Add nine tools

**Files:**
- Create: `data/workbench-seed.json`, nine pages in `src/content/docs/catalog/`
- Modify: `scripts/build-catalog.ts` (`loadRows`), `data/catalog-dependencies.json`, `data/catalog-count.json` and the documents that quote it, `CHANGELOG.md`
- Test: `scripts/workbench-seed.test.ts`

**Interfaces:**
- Produces: rows in the existing `SeedRow` shape. Every `source_url` is the plain repository address, because that is what a plan is matched on.

| Name | Ecosystem | `source_url` |
|---|---|---|
| llama.cpp | other | `https://github.com/ggml-org/llama.cpp` |
| llmfit | rust | `https://github.com/AlexsJones/llmfit` |
| newmean-pii | py | `https://github.com/newmean-ai/pii` |
| Operational Ontology | js | `https://github.com/gura105/operational-ontology` |
| lot-map | js | `https://github.com/alexeyw/lot-map` |
| GraphHopper | kotlin (the Catalog's group for Java) | `https://github.com/graphhopper/graphhopper` |
| Agency 26 reference app | js | `https://github.com/GovAlta/agency-26-hackathon` |
| addyosmani/agent-skills | other | `https://github.com/addyosmani/agent-skills` |
| mattpocock/skills | other | `https://github.com/mattpocock/skills` |

- [ ] **Step 1: Finish the check on each tool, before writing anything.** Read its package files and search its source for every import, address and key in `excluded-provider-signals.yaml`. Note what it contacts by default. Test files, examples and benchmark tools do not count against it; anything a builder runs does. If one can be set to send data to a banned company, it moves to the "needs a recipe" group and Martin is told. Write the results in the pull request.
- [ ] **Step 2: Write the failing test** in `scripts/workbench-seed.test.ts`: `loadRows()` includes every row of `data/workbench-seed.json`; no row is in `REMOVED`; no owner or package is excluded; every `source_url` is a repository address with no path after the name.
- [ ] **Step 3:** Run `node --import tsx --test scripts/workbench-seed.test.ts`. Expected: FAIL, the file does not exist.
- [ ] **Step 4:** Write the seed file, and have `loadRows` read it beside `data/atproto-seed.json`, so a rebuild keeps these rows.
- [ ] **Step 5:** Run `tsx scripts/build-catalog.ts --add data/workbench-seed.json` with `GITHUB_TOKEN` set for that command only. Expected: nine new pages, and `git status` shows no existing page changed. Then run `npm run deps:refresh -- <the nine slugs>` and update the count.
- [ ] **Step 6:** On the two skills pages, add the note from decision 3.
- [ ] **Step 7:** Run `npm test`, `npm run check`, `npm run enforce`. Expected: all pass.
- [ ] **Step 8:** Commit: `Add nine tools from the Workbench's starting points`

### Task 3: Keep the starting points and the Catalog in step

**Files:**
- Create: `spec/handoff/fixtures/starting-points.json`, `src/lib/handoff/starting-points.test.ts`
- Modify: `spec/handoff/README.md`, `spec/handoff/CHANGELOG.md`, `package.json` (`handoff:test`), `gate.ps1`

**Interfaces:**
- Produces: `{ "starting_points": [{ "id": string, "pieces": [{ "source_id", "title", "url", "kind", "role" }] }] }`, with the six ids `private`, `docs`, `assistant`, `place`, `teach`, `trust`. It lists every piece, in the Workbench's order.

- [ ] **Step 1: Write the failing test.** For each starting point, `reconcile` against the real Catalog and policy. Every piece with the role `dependency` has the status `matched_eligible`, `matched_under_review` or `matched_advisory`. None is `blocked` or `unmatched_dependency`. Pieces with the role `model_provider` may be `unmatched_dependency`, but never `blocked`.
- [ ] **Step 2:** Fill the list with today's starting points and run `npm run handoff:test`. Expected: FAIL, naming the pieces in the table above.
- [ ] **Step 3:** Change the list to the new starting points in Task 5. Leave llm-wiki-v2 out until pull request 2.
- [ ] **Step 4:** Run `npm run handoff:test`, `node spec/handoff/scripts/check.mjs` and `gate.ps1`, one after another. Expected: all pass.
- [ ] **Step 5:** Commit: `Check that every starting point can carry over`

Then: draft pull request, Martin's review, merge, and a check of the live Catalog.

---

## Pull request 2, WeCan: a lockdown recipe for llm-wiki-v2

### Task 4: Recipe, test and entry

**Files:**
- Create: `src/content/docs/recipes/llm-wiki-provider-lockdown.mdx`, the entry page
- Modify: `data/workbench-seed.json`, `scripts/build-catalog.ts` (`LOCKDOWN_RECIPES`), the three `recipes/index.mdx` pages, `scripts/a11y-check.mjs`, `src/lib/learn-path.ts`, `spec/handoff/fixtures/starting-points.json`, `TRANSLATIONS.md`, `CHANGELOG.md`

**Interfaces:**
- Consumes: Ollama's recipe as the pattern, and as the model runner this recipe points to.
- Produces: the entry `llm-wiki-v2`, `source_url` `https://github.com/crow-hq/llm-wiki-v2`, with `provider_agnostic: true`.

- [ ] **Step 1: Read the tool's own source and documents** for every way to choose a provider: the settings file, environment variables, command line, web settings page, and the separate setting for embeddings. The first look found the providers `openrouter`, `orcarouter`, `openai`, `gemini`, `ollama` and `custom`. `custom` accepts any address, so the recipe must cover it.
- [ ] **Step 2: Ask Martin before downloading.** Name the file, its source and its size.
- [ ] **Step 3: Add the entry before the recipe** and run `npm run enforce`. Expected: FAIL, because it has no recipe.
- [ ] **Step 4:** Write the recipe: keep it on Ollama, block the excluded companies' addresses, and show the builder how to confirm both.
- [ ] **Step 5: Test it against the real tool** in a sealed container, as with Ollama. Ask a question about a sample document and record every address it tries. Then set it to OpenAI on purpose and confirm the block stops it. State which systems were not tested.
- [ ] **Step 6:** Run `npm run enforce`, `npm test`, `npm run a11y` and `gate.ps1`, one after another. Expected: all pass.
- [ ] **Step 7:** Commit: `Add llm-wiki-v2 with its lockdown recipe`

If the block does not hold in Step 5, the tool stays out. "Ask my documents" then has ruVector and operational-ontology.

---

## Pull request 3, Workbench: the new starting points

This goes in the same pull request as the "Check this plan at WeCan" button (Tasks 4 and 5 of the link plan), so the Workbench is published once.

### Task 5: Suggest pieces that carry

**Files:**
- Modify: `public/data/guide.json`, `public/data/depth.json`, `public/data/items.json`, `public/js/handoff.js` (`roleFor`), `public/js/build.js`, `scripts/validate.mjs`, `scripts/validate-handoff.mjs`
- Copy unedited from WeCan: `spec/handoff/`

**Interfaces:**
- Changes: `roleFor(kind)` becomes `roleFor(item)`. It returns `item.role` when set, and otherwise today's answer for `item.kind`.

| Starting point and question | New suggestions |
|---|---|
| Privately: what will run | `ollama-ollama`, `mozilla-ai-llamafile`, `llama-cpp-v1`, `llmfit` |
| Privately: what protects personal details | `newmean-pii` |
| Privately: how will I check its answers | `ai-nutrition-labels-mit` |
| Privately: how will I learn | `llm-book-dessler` |
| Documents: what finds the right page | `llm-wiki-v2-crow`, `ruvector-ruvllm` |
| Documents: how will I check its answers | `capraro-ai-advice-i-dont-know` |
| Task: who does the work | `goose-agent` |
| Task: what keeps it inside the lines | `dabit3-agent-gate`, `newmean-pii` |
| Neighbourhood: what will people look at | `citycore-leuven-map`, `graphhopper` |
| Neighbourhood: how will I capture the place | `polycam`, `skyebrowse` |
| Teach: what will learners use | `primer-wharton`, `partyrock-aws` |
| Teach: what will I teach from | `llm-book-dessler`, `nvidia-dli-accelerated-data-science-teaching-kit` |
| Check: is it right | `prolific-ai-research`, `healthllm-hub` |
| Check: what has gone wrong before | `mit-ai-incident-tracker`, `apollo-llm-strategic-deception` |

Questions not listed keep their suggestions.

- [ ] **Step 1: Write the failing checks.** In `validate.mjs`: the pieces in `guide.json`, with their addresses and roles, equal `spec/handoff/fixtures/starting-points.json`. In `validate-handoff.mjs`: `roleFor({ kind: 'tool' })` is `'dependency'`, and `roleFor({ kind: 'tool', role: 'reference' })` is `'reference'`.
- [ ] **Step 2:** Run `npm run check`. Expected: FAIL on both.
- [ ] **Step 3:** Change the suggestions. Give `polycam`, `skyebrowse`, `partyrock-aws`, `citycore-leuven-map` and `primer-wharton` the role `reference`. Point `llama-cpp-v1` at `https://github.com/ggml-org/llama.cpp`, and update its title and summary to match. Reread `depth.json` for each starting point and fix any words about a piece that left.
- [ ] **Step 4:** Apply decision 4, after Martin has seen the list. Clear every reference to a removed item (`related`, `patterns`, `links`, `choices.json`), which `npm run check` reports.
- [ ] **Step 5:** Run `npm run check`. Expected: PASS. Open all six starting points at 1280, 768 and 390 px, in dark mode and with text at 200%.
- [ ] **Step 6:** Commit: `Suggest starting pieces that WeCan can check`

## When it is finished

For each of the six starting points, I pick every suggestion at the Workbench, press the button and compare what WeCan shows with the table in "What a builder gets". I do this on the two live sites, on a computer and at phone size.

## Order

1. Pull request 1.
2. Pull request 2. Pull request 3 can wait for it, or go first without llm-wiki-v2.
3. Pull request 3, then the Workbench is published by hand with Martin's yes.

## If something goes wrong

- WeCan: undo the pull request. An entry that turns out to be unsafe goes into `REMOVED` with its reason.
- Workbench: publish the version before it.
