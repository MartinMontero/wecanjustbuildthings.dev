# Import a brief from the AI Research Workbench

The [AI Research Workbench](https://fire.wecanjustbuildthings.dev) is the hearth: the place a builder learns how the fire works, questions what they want it for, and decides what to build. WeCan is the forge: the place that decision meets the catalog and the exclusion policy. The handoff is the file a builder carries from one to the other. The builder stays the architect the whole way. The brief proposes, WeCan checks, and the builder decides.

This page covers what WeCan does with a brief. The format itself, `aiw.handoff/1.0`, is defined by the contract in `spec/handoff/` (CC0), which includes its own decision log. That folder is meant to move to its own neutral repository, `MartinMontero/wecan-handoff`; until it does, it is the canonical copy.

## What it does

Build Studio opens with two choices: "Start fresh" or "Bring a plan from the workbench". The second opens a handoff file, shows what WeCan found, and offers "Carry on with this plan". It is in English, Spanish and Arabic.

What carries over (`src/lib/handoff/carry.ts`):

- **Words.** The project name, goal, reason and what good looks like fill in step 1. The builder reads them there, in full, and can change them. They are told that these words become instructions for their AI. This is rule D10 in the contract's decision log.
- **Tools.** Only pieces found in the catalog that passed the policy, under their catalog names. A piece with a warning, or still under review, carries only if the builder ticked its box.
- **Nothing else.** Notes, piece titles, the written plan, open questions and custom rules never reach a generated file.

Pieces that did not carry are listed on steps 2 and 3, with the reason. If the policy or the catalog did not load, no tool carries. If the builder already has a project, WeCan asks before replacing it.

The choice appears only when the site is built with:

```
PUBLIC_HANDOFF_IMPORT=on
```

Any other value, or no value, opens Build Studio at step 1. To roll back, unset the flag and rebuild. There is no data to migrate.

## A plan in a link

The plan can also arrive in the address of the Build page, after `#plan=` (rule D11 in the contract's decision log). Browsers do not send that part of an address to a server.

- A small script at the top of the Build page takes the plan out of the address, before the visitor counter or Build Studio runs.
- `src/lib/handoff/link.ts` unpacks it. It refuses more than 16,000 characters, and stops as soon as the unpacked text passes 256 KB.
- From there it is treated exactly like a file: the same parser, limits, policy check and question before saved work is replaced. The screen says the plan came in a link.
- The browser keeps the link in its own history, and may copy it to the builder's other devices. WeCan cannot remove it. The Workbench says so before the builder presses the button, and offers a file instead.
- With `PUBLIC_HANDOFF_IMPORT` off, the address is still cleaned and the plan is ignored.

## What happens to the file

- The browser reads it. Nothing in it is sent to the Worker or anywhere else. The screen's only requests are the two static files Build Studio already loads, `/catalog.json` and `/policy.json`.
- Before any field is read, the file is refused if it is larger than 256 KB, nests more than 8 levels, or uses the names `__proto__`, `constructor` or `prototype` anywhere.
- The file is refused if two pieces share an id. Acknowledgements are recorded by piece id, so a shared id could let one tick acknowledge two pieces.
- Fields are copied by an allowlist into fresh objects. Fields WeCan does not know are counted and ignored.
- Every address must be `https`. WeCan shows only the domain and never fetches or links a brief's addresses.
- All brief text, including notes and the written plan, is shown as text. It is never rendered as markup. Only the four fields above can become instructions, and only after the builder has seen them.

## Reconciliation statuses

Each piece gets one primary status, the most serious that applies, with any others listed beside it.

| Status | Shown as | What it means |
|---|---|---|
| `blocked` | Blocked | The catalog lists it as blocked, or its source belongs to an organization the exclusion policy names, or its address is a service the policy names. It must be removed or replaced. |
| `unmatched_dependency` | Not in the catalog | Meant to be built on, but WeCan has no catalog entry for it. A person must review it, or the builder removes it or picks a catalog tool. |
| `rule_conflict` | Breaks your rules | It breaks one of the builder's own rules: keep it local, open only, nothing paid. This is the builder's rule, not WeCan's policy. |
| `matched_advisory` | In the catalog, with a warning | Eligible, but carries an origin advisory. Never picked by default. Needs an acknowledgement. |
| `matched_under_review` | In the catalog, review not finished | Eligible, but human review is not finished. Needs an acknowledgement. |
| `matched_eligible` | In the catalog | Can be used in a starter. |
| `reference_only` | Reference only | A paper, guide, example or dataset, or a catalog dataset. Never enters a list of software to install. |
| `reasoning_gap` | Reasoning gaps | A reasoning question is unanswered or left open. Never blocks anything. |

Matching uses the piece's address against each catalog entry's repository, registry and home page addresses first, then the exact name when only one entry has it. There is no fuzzy matching. A name shared by more than one entry is reported, not guessed.

## Hard rules

These are enforced in `src/lib/handoff/reconcile.ts` and tested in `src/lib/handoff/reconcile.test.ts`.

- Duplicate piece ids are refused by the parser, and the reconciler also treats any shared id as never acknowledged, so it cannot reach policy-clean even if a caller skips the parser.
- A brief is labelled policy-clean only when the policy and catalog both loaded, there is at least one dependency, none is blocked, none is unmatched, and every advisory or under-review dependency has been acknowledged on the screen.
- Policy-clean describes dependency policy only. It does not mean the project is complete, safe or verified.
- Workbench metadata is never policy evidence. Its readings of openness, cost and where a piece runs are used only to check the builder's own rules.
- Reasoning is never policy. A persuasive answer does not change any status. The test suite includes a brief whose reasoning argues for a blocked tool, and the tool stays blocked.
- Policy gates and reasoning gaps are drawn as separate sections. Gates have solid, verdict-coloured edges. Reasoning gaps have a dashed edge and no verdict colour.
- Every valid contract fixture is run against a test catalog and against this repository's real catalog and policy. None may be labelled policy-clean while a dependency is unresolved.

## Files

- `src/lib/handoff/schema.ts`: types and the parser.
- `src/lib/handoff/reconcile.ts`: the reconciler.
- `src/lib/handoff/link.ts`: takes a plan out of a link.
- `src/lib/handoff/carry.ts`: what a checked plan may bring into Build Studio.
- `src/components/HandoffImport.svelte`: the screen, with its text in `src/components/studio/import-strings.ts`. `src/components/BuildPage.astro` reads the flag.
- `spec/handoff/`: the contract. Change it here, run `node spec/handoff/scripts/check.mjs`, then copy `schema/`, `fixtures/` and `scripts/validator.mjs` with `validator.d.mts` into the Workbench's `spec/handoff/`.
- `npm run handoff:test` runs the four handoff test files. `npm run test`, and so `npm run verify:all`, already includes them.

## Compatibility

| WeCan | Reads | Workbench exports |
|---|---|---|
| This version | `aiw.handoff/1.x` | `aiw.handoff/1.0` |
