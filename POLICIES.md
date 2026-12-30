# Policies

This is the authoritative companion to the site's
[exclusion policy](https://wecanjustbuildthings.dev/policies/) and
[enforcement](https://wecanjustbuildthings.dev/policies/enforcement/) pages.
Agents and skills should read this file first.

## The exclusion policy

The purpose is to keep people's data out of the reach of five companies with a record
of misusing or mishandling it: **Meta**, **OpenAI**, **xAI** and **X** (formerly
Twitter), and **Oracle**. Judge a tool by **where data goes and who controls it**, not
by who wrote it or whose name appears in it. The record, with sources, is on the site.

- **Kept out:** anything that sends data to one of the five, or needs their account,
  device, tracker, ad kit or cloud.
- **Only with a provider-lockdown recipe:** anything that can reach them but works
  without them.
- **Can be listed, with an origin label:** something they made that is open source and
  has passed the test below. Until it has, it stays out.
- **Never a reason to exclude:** a mention, research, criticism, or a privacy warning.

### The test

Never accept a README, a marketing page, a license badge or a tool's own description
as evidence of where data goes. A pass needs all four:

1. The source is open, under a recognized open-source license.
2. The source was read: every place it, or a package it needs, can open a connection.
3. The tool was run and used with every connection recorded, and none reached the five.
4. The result is written down: version, date, what was done, what was not covered.

If any part is missing, say "not tested". Do not say "sends nothing".

Requiring OpenAI's client library is not in itself a reason to exclude a tool: the
library calls whichever address it is given. Check every place the tool creates a
client, its search (embedding) model, and any tracing or usage reporting.

**The programs below do not run this test.** They look for names, packages and
addresses, and they still block by owner. That is deliberate: a tool made by one of
the five stays blocked until someone has done the test. Entries that
already carry a `meta-origin` label from before this rule still need it too.

The machine-readable list is `enforcement/excluded-organizations.yaml`, with
per-ecosystem signals. The data-flow signals are
`enforcement/excluded-provider-signals.yaml`.

## Three-layer enforcement (blocking)

1. **Layer 1 — direct dependencies.** Manifest parsing (8 ecosystems) +
   catalog-frontmatter ownership check.
2. **Layer 2 — transitive tree.** Lockfile walking (13 formats) with full chain
   output. Closure-only formats (`pubspec.lock`, `gradle.lockfile`,
   `requirements.txt` without `# via`) detect presence but cannot trace the chain,
   and say so.
3. **Layer 3 — provider strings.** Source scan for excluded SDK imports,
   endpoints, and config keys; imports weighted highest, endpoints/config keys
   reported for review (they can appear in negative contexts).

All three run on every PR (`verify.yml`) and weekly (`license-watch.yml`).

## Configurable tools: the provider-lockdown recipe (NOT an exemption)

The exclusion is absolute; nothing is exempt from it. A tool that is itself
*configurable* to reach an excluded provider at runtime (e.g. a BYOK model picker)
is admitted **only** under a **provider-lockdown recipe** that **forbids** every
excluded provider and proves they are unreachable. The recipe enforces the
prohibition — it never grants permission to use an excluded provider. The recipe
contract (enforced by `enforcement/cli.ts layer3 --recipes`):

- `target_entry_slug` must resolve to a catalog entry with `provider_agnostic: true`
  (the tool has a configurable provider picker);
- every excluded **LLM provider** must appear in `must_not_be_one_of`;
- no "permitted" provider may itself be an excluded org;
- verification steps must block the excluded providers' endpoints.

A recipe that fails to forbid an excluded LLM provider is **rejected** by the build.

### The one exception to the dependency block

A tool that needs a package from an excluded company fails the build. There is one exception,
for two of OpenAI's Python packages: `openai`, because it calls whatever address it is given, and
`tiktoken`, a word counter, because it only fetches files from one address, which can be blocked. All of
these must be true, and `enforcement/lockdowns.ts` checks them on every run:

- a valid lockdown recipe targets the tool;
- `data/tool-tests.json` names a written report and the records of two sealed runs, one with a proxy;
- those records show the tested version, a clean finish, and no contact beyond the computer's own
  model and the test pages. The program reads the raw log and decides; nobody can just say it passed;
- the code and blocked names on the recipe page are the ones that ran. Change them and the test no longer counts;
- the tested package and version are the ones in `data/catalog-dependencies.json`;
- those two are the only excluded packages the tool needs, and the only ones installed in the test;
- the recipe blocks `api.openai.com`, and OpenAI's file storage too if `tiktoken` is there.

A new version is blocked until it has been tested. Add a line to `data/tool-tests.json` only
after [the test](#the-test) above has been done and written down.

We run these tests ourselves, on our own computer. The program can tell that a record is incomplete or
out of date. It cannot tell that one was forged, so any change to the list, the records, the test
programs or this check needs two reviews.

The Build page never puts one of these tools in a project. A generated project cannot carry out the
recipe's steps, so it points to the recipe instead.

## Verification standards for catalog entries

- `license_spdx` is a valid SPDX id read from the primary source.
- `verified` entries pin `license_source_commit_sha`; otherwise `under_review`.
- Maintenance status is derived from primary-source activity:
  `active` < 90d, `minimal` < 12mo, `dormant` < 36mo, `abandoned` ≥ 36mo / archived.
- **Skip-and-flag, never silent:** if a primary source is unreachable, the entry
  is written `under_review`/`blocked` with a documented reason — never omitted.

## Appeals

Exclusion calls can be contested (e.g. a genuinely community-owned package under a
scope that overlaps an excluded org). Open an issue. Layer 3's import-context
matching exists to disambiguate, and false positives are corrected in the engine
(with a regression test), not suppressed silently.

Humans decide what tooling can't: editorial judgment, new-category structure, and
contested exclusions. Everything checkable is checked by tooling.
