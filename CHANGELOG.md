# Changelog

All notable changes to wecanjustbuildthings.dev, MVP → v1 (2026-09-07).
Milestones follow PLAN.md (M0–M8); PR numbers are the merge records on `main`.

## 2026-12-29

### Changed
- **The exclusion policy** now asks where people's data goes, not who wrote the code. It gives each
  company's record with sources, and says what counts as proof: code that has been read, run and watched,
  never a README. The programs still block by owner until a tool has passed.
- Oracle joins Meta, OpenAI, xAI and X on the list.

### Added
- Browser Use, Haystack and Mem0 are back in the Catalog, each with a lockdown recipe. We read their code,
  then ran them with the recipe in place, sealed off from the internet. None contacted the five companies.
- The dependency check has one narrow exception. A tool may need OpenAI's Python library only with a valid
  lockdown recipe and the raw logs of sealed runs, which the check reads for itself. A new version, or a
  change to the recipe's code, is blocked until it is tested.
- OpenAI's `tiktoken` is now on the excluded list. Only a tool with a tested recipe that blocks its download
  address may need it. LLM Guard needs it and has no recipe, so it is out of the Catalog for now.
- The Browser Use recipe now blocks the five companies inside the browser, not only the addresses we list by name.
- Changing those logs, the list of tests or the check itself now needs two reviews.
- **Check** still marks these tools as a problem, and links to the recipe. **Build** never puts
  one of the three in a project, and shows its recipe instead. It no longer picks Ollama or Goose for you.

## 2026-12-28

### Added
- **Build** can open a plan from a Workbench link, with no file to save or find. The plan is not sent to
  a server, is checked exactly like a file, and nothing carries over until you say so. The Workbench
  button that makes these links comes next.
- Nine tools in the Catalog: llama.cpp, llmfit, newmean-pii, Operational Ontology, lot-map, GraphHopper,
  the Agency 26 reference app, and two collections of skills for coding agents. They are for the
  Workbench's starting points, and a new check makes sure every tool those suggest can carry over.
- The blocklist names Mapillary, which Meta runs. **Build** also blocks any piece of a Workbench plan
  that lives on Meta's, OpenAI's, xAI's or X's own website, and God's Eye View, which cannot work
  without Mapillary's package. It gives that reason instead of "not in the Catalog".

### Changed
- **Learn** opens on a path of five steps, with one next step on every page. The side menu follows
  the same order, and everything else sits under Reference. No address changed.
- The Learn pages no longer recommend Aider, which requires OpenAI's code library.
- **Check** says "clean" only when everything a package needs was checked. It now says when a
  package needs code from a blocked company, and when we have not checked. Problems come first,
  each with a link to find another tool, and packages first made by Meta, such as React, say so.
- **Check** now looks at the version you ask for. It shows which version it read, never answers for
  a different one, and stops saying "clean" when its record is more than 90 days old.
- **Build** pins the version whose dependencies were checked. It marks any tool we could not fully
  read, on screen and in the files, and never picks one for you.
- 78 Catalog pages said a tool "declares no dependency" on a blocked company when we had not been
  able to read its dependencies. They now say that.
- The Goose guide, the Quickstart and Build name Meta alongside OpenAI and xAI, link to the Goose
  lockdown recipe, and explain what to watch for with OpenRouter.

### Fixed
- A tool that needs a blocked package now always fails the policy check. A waiting list used to let it through.
- Dependency files that point to another file, or cannot be read, no longer count as fully read.
- Check reads `openai==1.0` and npm nicknames for blocked packages, which it used to miss.
- A lockdown recipe must forbid all three companies in every setting, not only between them.
- Rebuilding the Catalog no longer overwrites pages written by hand, such as `rsky`. That holds when it
  builds into another folder, and whatever the capitals in the file name.
- The Goose install command, which led to a missing page, in all three languages.
- Long commands in the Quickstart and the Goose guide wrap, so nobody has to scroll sideways.
- The project's own instructions describe the audience as builders who direct AI agents,
  whatever their background.

### Removed
- `rocksdb`, `zstd` and `zstandard`. All three are wrappers around code made by Meta, and their
  pages wrongly said they had no Meta-owned part. A rebuild of the Catalog can no longer bring them back.
- 16 AI tools that require OpenAI's own code library: AgentScope, AgentVerse, BabyAGI, CAMEL-AI,
  Cognee, Composio, CrewAI, DeepEval, GPT-Engineer, gptme, Khoj, MetaGPT, Opik, Preloop, Ragas
  and Vocode.
- 23 more tools that the new dependency check found requiring the same library: AgenticsJS,
  Aider, browser-use, ChatDev, continual-harness, Devika, GitHub Agentic Workflows (gh-aw),
  GPT Pilot, Graphiti (Zep), GraphRAG, Guardrails AI, Haystack, Invariant, LLMling-Agent,
  LocalAI, Mem0, OmniParser, Pipecat, Promptfoo, RA.Aid, RepoAgent, Self-Operating Computer
  and SuperAGI.
- 40 AI tools that can be set to send data to OpenAI and have no provider lockdown recipe yet: ACP
  (Agent Control Plane), Agentic QE Fleet, AgentOps, AnythingLLM, AutoGPT, ClaraVerse, Cline,
  Crush, Dify, DSPy, ElizaOS, Google ADK, GPT4All, Helicone, HiClaw, Inspect, Jan, Kilo Code,
  Laminar, Langflow, Langfuse, LiveKit Agents, Mastra, mcp-agent, n8n, NeMo Guardrails, Notte,
  OpenCode, OpenHands, OpenLLMetry, PraisonAI, PydanticAI, Qwen Code, Ruflo, Semantic Kernel,
  Strands Agents, Swarms, TEN Framework, Warp and Weave. Each can come back once it has a recipe.
  Goose and Ollama have one.
- 26 more for the same reason, found by a second search: Activepieces, Agno, Arize Phoenix, AutoGen,
  BeeAI Framework, bolt.diy, Bytebot, Continue.dev, Flowise, LaVague, Lead-Agent, LlamaIndex,
  Microsoft Agent Framework, Onyx, Open Interpreter, OWL, Plandex, R2R, RAGFlow, Rebuff, Roo Code,
  SeleniumSelfHealing.Reqnroll, Skyvern, smolagents, Stagehand and txtai.
- SWE-agent, for the same reason, and Void, which was rebuilt with OpenAI's Codex as one of its parts.
  AnythingLLM also leaves the models page.
- Quivr, which pulls in a small code library made by Meta under an old account name.

### Security
- The blocklist knows Meta's new GitHub name, `meta`, and five more accounts Meta publishes from.
- The source scan now catches the Meta Pixel, Meta's hosted Llama service, and tools that
  reach OpenAI through a ChatGPT sign-in.
- The first provider-lockdown recipe: set Goose to a permitted AI company and block Meta,
  OpenAI and xAI on the builder's own computer. Every recipe must now forbid Meta as well.
- A lockdown recipe for Ollama: turn its cloud features off, and block the addresses it can use to
  pass messages to OpenAI.
- Both lockdown recipes now stop a web proxy from going around the address block, and check the
  tool itself, not only the terminal.
- The Ollama recipe turns the cloud off on Linux when you start Ollama yourself, not only when it
  runs as a system service. Before, those steps left it on.
- Both lockdown recipes are marked security-sensitive, so a change to them asks for two reviews.
- The proxy commands in both lockdown recipes keep a list you already have, instead of replacing it,
  and on macOS and Linux they set both spellings of the setting, because programs read different ones.
- Go modules are blocked for every GitHub account on the blocklist, not a separate shorter list.
- React, React Native and Metro keep their "made by Meta" label when the Catalog is rebuilt, even
  though their code moved to another GitHub account.
- The source scan now reads web pages, templates and `.env` files, and catches every JavaScript
  package on the blocklist, plus X's own packages in Python, Ruby, Kotlin and Go.
- Packages a project marks as optional no longer count as required when its repository is read.
- X (formerly Twitter) is excluded together with xAI: its accounts, packages, API, embedded
  posts and ad pixel.
- The Catalog check now looks at what each tool depends on, not only at its name. A tool with
  no dependency record fails the check. Tools whose dependencies could not be read are counted.

## 2026-12-27

### Added
- A plan from the AI Research Workbench now carries on into Build Studio, in English,
  Spanish and Arabic. Your goal, reason and what good looks like fill in the first step,
  where you read and change them. Blocked or unchecked pieces never carry over, and the
  page lists what was left behind.

### Changed
- The **Catalog** starts from what your project must do, with nine choices such as
  "Let people sign in" and "Store records". Search is on the first screen, filters fold
  away on phones, and the page address keeps your place. A tool nobody has described yet
  says so. In English, Spanish and Arabic.
- A tool's page shows its status beside "Build with this", and a link back to your list.
- 57 tools have a plain description written from their own pages. Two of them,
  `async-std` and `crypto-js`, now say that their makers have discontinued them.
- **Build** is one path: Describe, Blueprint, Build it. It opens with "Start fresh" or
  "Bring a plan", shows less at once, and keeps every warning in view.
- Build Studio remembers your step after a reload or a change of language, and asks
  before it clears your project.
- Build Studio shows "verified" or "under review" beside every tool you can swap in.
- Home and How it works describe the builder as the architect who directs AI agents and
  works with their community, in English, Spanish and Arabic. The first menu item is "Home".

### Fixed
- "Build with this" on the Dart `atproto` page adds the Dart tool, not the Python one.
- Tools still under review no longer show "License verified" in Build Studio or in the
  starter files.
- Header controls no longer run off the edge on windows between 896 and 1,030 pixels wide
  when you are signed in, or in Arabic.
- A returning builder no longer sees Build's first question flash by.
- Connecting GitHub from the Spanish or Arabic Build page returns to that language.
- The GitHub and Goose guides name the Build page's current buttons, in all three languages.
- Pages no longer say or imply that the whole catalog is verified or license-checked.
  450 of the 2,160 entries are verified; the rest are under review. The Catalog,
  Build and guide pages now say that every entry is screened against the exclusion
  policy and shows its own status, in all three languages. A test keeps it that way.
- On phones and narrow windows, the Catalog's filters no longer slide over the tools
  and block "Add to build".
- On phones, controls reached with a keyboard no longer hide behind the bottom menu,
  and neither does the Catalog's "in your build" bar.

- In the Catalog, "Clear all" keeps the need you chose, and a longer list is still long
  when you come back to it. Keyboard and screen-reader visitors keep their place after
  "Try again", and a failure to load is announced.
- Searching the Catalog for a name shown on a card, such as "atproto (dart)", finds it.
- `bitcoin-payment-instructions`, `lightning`, `lightning-invoice` and `secp256k1` link to
  their new home at git.rust-bitcoin.org.

### Security
- Bluesky sign-in reads at most 64 KB of any one response.
- Updated packages used to build, test and deploy the site, including Wrangler 4.177.0.
  This clears known security problems in `brace-expansion`, `compression`, `devalue`,
  `fast-uri`, `ip-address`, `semver`, `sharp`, `undici` and `ws`.

## 2026-12-26

### Added
- **One menu with five destinations** (Start, Learn, Catalog, Check, Build): a
  side rail on computers and a bottom bar on phones. Every address is unchanged.
- Language, theme and sign-in in the footer on phones. Home had none of them there.

### Changed
- **Home** has one promise, one main button and a picture of how you, WeCan and
  your AI work together. The longer explanations are still there, opened on demand.
- "Open-source fabrication" is now "Open-source agentic development", in all three
  languages.
- The browser checks (`a11y`, `test:e2e`, `audit:mobile`) now also run on Windows.

### Fixed
- The sign-in panel's Continue button no longer runs off small phone screens.
- Home no longer says or implies that every tool in the catalog is verified. It now
  explains what "Verified" and "Under review" mean.
- Sign-in labels arrive in the page's language instead of being swapped in on load.

## 2026-12-24

### Added
- **Import a brief from the AI Research Workbench** (off by default,
  `PUBLIC_HANDOFF_IMPORT=on` to show it on `/build/`): reads an
  `aiw.handoff/1.x` file in the browser and shows how each piece reconciles
  against the catalog and exclusion policy, with reasoning gaps kept apart from
  policy gates. Check only; no starter is generated yet. See `docs/HANDOFF.md`.
- `/catalog.json` entries carry `homepage` so a brief can be matched by address.
- `spec/handoff/`: the `aiw.handoff/1.0` contract (CC0) with its schema,
  fixtures, decision log and checker, kept here until it has its own repository.

### Changed
- Catalog and guides refocused on general open source and AT Protocol; sign-in
  is Bluesky only.

## [Unreleased]

### Security
- **Exclusion engine fails closed on unreadable input** (W0, BuilderOS audit):
  the Layer 1/Layer 2 tree scans used to log a warning for a manifest or
  lockfile they could not parse and then count it as clean, so a broken
  `pyproject.toml` declaring an excluded package passed. Now any unparseable
  manifest or lockfile, unresolved yarn merge conflict, lockfile with no reader
  (`bun.lockb`, `deno.lock`, `Pipfile.lock`, `pdm.lock`), unreadable file, or
  missing/unlistable `--tree` directory fails the run (exit 1) with a named
  reason. Covered by `enforcement/tests/fail-closed.test.ts`.
- **Catalog, recipe, skill and Layer 3 checks fail closed too.** A page whose
  YAML frontmatter did not parse was silently dropped (so a catalog entry's
  declared dependency was never checked); a `--catalog` / `--recipes` path or a
  Layer 3 `--tree` that did not exist passed with nothing scanned. These now
  fail with `unparseable_frontmatter`, `unreadable_directory` or
  `unreadable_file`. An absent `--skills` directory still passes (documented
  as a legitimate state). Covered by `enforcement/tests/fail-closed-docs.test.ts`.
- **Layer 1 reads `mix.exs` deps in every standard spelling** (`defp deps, do:
  [...]` and `defp deps() do ... end` used to yield zero deps) **and reads
  Maven `pom.xml`** (previously no Maven support although the policy lists
  `maven_groups`): dependencies, managed dependencies, plugin dependencies,
  build/reporting plugins, extensions and parent, per the Apache Maven POM
  Reference; exclusions and relocations are not counted. Malformed XML fails
  closed. Covered by `enforcement/tests/layer1.test.ts` and `maven.test.ts`.
- **Layer 2 reads `bun.lock`** (Bun's text lockfile): every package row is
  checked against the policy, with chains resolved by a port of Bun's own
  lookup rule (`find_resolution`, oven-sh/bun `src/install/lockfile/bun.lock.rs`).
  Unknown `lockfileVersion` values (Bun defines 0-3) and unrecognised row
  shapes fail closed. The binary `bun.lockb` still fails as unsupported.
  Covered by `enforcement/tests/bun-lock.test.ts`.
- **proxy-addr 2.0.7→2.0.8** (transitive via `@lhci/cli`→`express@4.22.2`,
  dev-only): fixes GHSA-jqcg-44mw-7w3h (CVSS 9.1 CRITICAL, IPv4-mapped IPv6
  trust-subnet spoofing), the actionable CRITICAL tracked in issue #77 that
  blocked the nightly security re-scan. `express@4.22.2` already ranges
  `proxy-addr ~2.0.7`, so the fix is a lockfile-only re-resolution — no
  parent bump, no override. Guarded by a new lockfile-assertion test
  (`scripts/security-lockfile.test.ts`) that fails if the vulnerable version
  is ever re-locked.
- **GHSA-26w7-cxv4-gfx2 acceptance renewed to 2027-02-23** (owner decision,
  2026-11-25). The Astro AVIF/libheif RCE is fixed only in astro >= 7.2.8;
  every ground of the `not_affected` VEX statement was re-verified first
  (static output, no runtime image processing, 0 `.avif` files, sharp 0.35.4
  with libheif 1.23.2). `osv-scanner.toml`, `.grype.yaml` and the VEX document
  are updated together. The Astro 7 upgrade that retires the acceptance is
  planned in `docs/astro-7-upgrade-plan.md` (BACKLOG C5).
- **GHSA-26w7-cxv4-gfx2 fixed at the source; the acceptance is retired.** The
  Astro 7 upgrade below puts `package-lock.json` on astro 7.4.14 (the advisory
  is fixed in 7.2.8+). An osv-scanner scan of the lockfile with no ignore
  configuration no longer reports it (the previous Astro 6.4.8 lockfile,
  scanned the same way, did), so the `[[IgnoredVulns]]` entry in
  `osv-scanner.toml` and the entry in `.grype.yaml` are deleted and
  `security/vex/2026-ghsa-26w7-cxv4-gfx2.openvex.json` is now `"status":
  "fixed"` (version 3). The same upgrade also clears the other Astro 6, Vite 7,
  `@astrojs/svelte`, `postcss-selector-parser`, `smol-toml` and
  `source-map-js` advisories the 6.x lockfile carried (65 lockfile advisories
  before, 47 after; none new). `security/vex/README.md` gains a short
  "Retiring a record" procedure.

### Changed
- **Astro 7 upgrade (BACKLOG C5; ruling G5 re-ruled for this slice by the
  owner, 2026-12-06).** `astro` 6.4.8 → 7.4.14, `@astrojs/starlight` 0.40.0 →
  0.43.2, `@astrojs/svelte` 8.1.2 → 9.1.6, `@astrojs/check` 0.9.10 → 0.9.12,
  `@astrojs/sitemap` 3.7.4 → 3.7.7 (Vite 8, the Rust compiler, Sätteri for
  Markdown). `engines.node` is now `>=22.23.4` (what Astro 7 and
  `@astrojs/svelte` 9 require; Cloudflare Workers Builds preinstalls 22.23.4
  and CI resolves the latest 22.x). The `sharp` override is kept (0.35.4).
  Done as "parity first" (owner decision): `scopedStyleStrategy: 'where'` and
  `compressHTML: true` are pinned in `astro.config.mjs` so styling behaves as
  before; adopting the new defaults is a later, separately screen-diffed
  change. Other edits: Starlight's removed `tagline` option deleted; the
  footer imports Starlight's stock `EditLink`, `LastUpdated` and `Pagination`
  from the public `@astrojs/starlight/components/*` export instead of the
  `virtual:starlight/components/*` modules (Starlight 0.42 ships compiled JS
  and no longer types those); `src/env.d.ts` references `@astrojs/starlight`
  so `Astro.locals.starlightRoute` is typed. Evidence: `gate.ps1` 12/12,
  `npm run verify:all`, e2e, a11y and mobile audits pass; 39 screens
  (13 routes × 3 widths) differ from before by at most 111 pixels of icon
  anti-aliasing, except the one layout change under "Known differences" below;
  the generated `_headers` keeps the same structure and 13 inline-script
  hashes (10 changed with Starlight's new theme, menu and sidebar scripts),
  and 42 page loads under that CSP raised zero violations.

### Release notes: browser floor
- **Higher minimum browsers (owner accepted 2026-12-06).** Starlight 0.42
  stopped officially supporting Chromium-based browsers older than 116, Safari
  older than 17.0 and Firefox older than 125. On phones that means iOS 16 and
  older (their Safari cannot be updated separately). The Starlight team no
  longer tests those browsers; the site may still work on them but is not
  promised to. caniuse global usage data (4 Dec 2026) puts browsers below the
  new minimum at about 2.8% of users worldwide (iOS Safari < 17 about 0.6%) —
  that is global data, not this site's audience.

### Known differences
- **Catalog explorer, desktop widths (72rem up to roughly 2,000px).** Starlight
  0.43 corrected its two-column page math: when a page asks for a content
  width wider than the screen leaves room for (our `workbench: wide` pages,
  `--sl-content-width: 92rem`), the right-hand "On this page" column now keeps
  its full width instead of being squeezed. The catalog content column is
  about 77px narrower at 1366px and the page about 1,200px taller there
  because card text wraps more. Tablet and phone widths are unchanged.
- **Build log.** `[WARN] [content] The collection "i18n" does not exist or is
  empty.` now prints on every build: Starlight tries to silence it by
  muting `console.warn` around the lookup, but Astro 7 emits it through its own
  logger (`astro/dist/content/runtime.js`), so the mute no longer catches it.
  Harmless; no `i18n` collection is defined on purpose.
- **Markup/typography.** Starlight's own chrome (theme picker, mobile menu now
  a popover, icon set) serialises differently, `&#x26;` is now `&amp;`, and
  one malformed dataset description (`Check under 'Obtain`) gets a closing
  instead of an opening quote from the new Markdown processor.

## [v1] — 2026-09-07

### Added
- **Design system v1:** token layer (light/dark), Build Plate hero,
  WorkOrderGrid landing, Receipt trust primitive (Astro + Svelte twin),
  verdict washes, Footer override, workbench page class. (M1 #61, M5 #69)
- **Guided build flow:** intent → blueprint → handoff (ZIP / GitHub / Goose
  deeplink), deterministic Mentor Engine, skills capture, in-browser
  exclusion re-check gating handoff. (M2 #62–64)
- **Trust surfaces:** catalog badges, `/policies/enforcement/` verdict band,
  Studio policy gate, receipt-styled PolicyChecker with localized verdicts.
  (M2 #62–64)
- **Catalog explorer:** responsive receipt-card grid, facet disclosures with
  live counts, designed loading/error/zero-result states, locale-aware CTA.
  (M3 #67)
- **Honesty chips:** every unconfirmed figure across Cost Estimator and Model
  Compass renders "unverified — awaiting human check" (en/es/ar) instead of
  `TODO: confirm`. (M4 #68)
- **i18n security gate:** 2 distinct approvals on security-sensitive pages,
  trusted-base checkout (M0 #56–60); locales en/es/ar across the product
  surface.
- **Arabic display face:** Readex Pro subset (32.6 KB, OFL) on `:lang(ar)`
  headings; self-hosted like all fonts. (M6 #70)
- **Console:** token-compliant standalone admin console; Bluesky sign-in;
  superadmin roster management. (M6 #70, earlier auth)
- **Verification layer:** VERIFICATION.md (measured ceilings + loop evidence),
  SHIP.md, this changelog, checkpoint test for the font/ledger invariants.
  (M6 #70, M8 this PR)

### Changed
- All five UI islands fully tokenized — zero `--sl-*`, zero raw hex, zero
  off-scale rems. (M4 #68)
- Landing: 18 stock CardGrid/LinkCard usages replaced by the bespoke
  WorkOrderGrid. (M5 #69)
- Copy register pass across landing + tool intros in en/es/ar (plain verbs,
  jargon defined on first use). (M5 #69)
- Hydration: `client:visible` for below-fold data islands; ModelCompass
  static-render evaluated and deferred with numbers. (M6 #70)
- Long catalog cluster lists skip off-screen layout/paint
  (`content-visibility: auto`) — `/pie/cooking/` Lighthouse perf 0.88 → 0.93+.
  (M8 this PR)
- Docs brought truthful: ROADMAP current, README/CLAUDE.md Workers Builds
  topology, admin-spec phase ledger, unified catalog counts, mobile-doc
  headers marked historical. (M7 #65)

### Security
- Dependency hygiene inside Astro 6: 34 → 16 advisories (HIGH 19 → 7,
  CRITICAL 0) — nanoid 3.3.12→3.3.18, js-yaml, postcss, sharp, qs and the
  dev chain; Astro-7-only remainder recorded accepted-with-evidence in
  AUDIT.md. (F-8 #66)
- Supply-chain stack verified: OSV/Grype/Syft/SBOM/VEX/zizmor present;
  Trivy stays excluded (CVE-2026-33634). (re-verified M8)
- guard.py stale-ref check recognizes GitHub's own commits (B13 #59).

### Owner-court (not shipped in v1, tracked in BACKLOG.md)
- B2 CSP ENFORCE flip · B3 Sveltia OAuth backend · B8 catalog corpus
  translation run · B9 native review of machine-translated pages ·
  B11/B12 deferred (Goose live loop, server-side recipe signing).
