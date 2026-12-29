# Decisions

The decision log for the handoff between the AI Research Workbench (the hearth, where a builder learns to understand the fire and decides what to build) and WeCan Just Build Things (the forge, where that decision meets a verified catalog and an enforceable policy). It lives here, in the neutral contract repository, rather than in either product, so neither side can change the seam alone.

Each entry says what was decided, why, and what would make us revisit it. A schema change needs an issue, a new fixture and a changelog entry here and in both products.

## D1. Artifact names and versions

Decided 2026-12-24.

- `aiw.handoff/1.0`: the brief the Workbench exports. Defined in `schema/aiw.handoff-1.0.schema.json`.
- `wecan.reconciliation/1.0`: the report WeCan produces when it reads a brief. Its status model is fixed in D4; its file schema will be written when WeCan first saves the report into a starter.
- `wecan.ship-receipt/1.0`: the receipt a generated starter will carry. Reserved name; not defined yet.

Versions are `MAJOR.MINOR`. A consumer accepts every `1.x` file and rejects any other major version with a plain message. Minor versions only add fields. A consumer that meets a field it does not know keeps the file as it is and does not render the field. When a 2.0 exists, WeCan will accept 1.x and 2.x for six months.

Why: two separate codebases with separate licences need a contract they can each test against without sharing code, a database or a login.

## D2. Licence: CC0 1.0

Decided 2026-12-24.

The schema, fixtures and documents here are dedicated to the public domain under CC0 1.0. MIT would also work. CC0 was chosen because the schema and fixtures are copied into both products: the Workbench is MIT and WeCan is AGPL-3.0-or-later. With CC0 a copy carries no notice to keep and creates no question about how two licences combine. Builders who copy a fixture into their own project inherit nothing either.

Revisit if anyone contributes code here that needs a warranty disclaimer of its own.

## D3. Who decides what

Decided 2026-12-24.

- The builder decides what to build, why, and what a person must always decide. The Workbench helps them get there and writes it down.
- WeCan decides what is admissible as a dependency, using its catalog, its exclusion policy and its enforcement engine.
- Neither overrides the other. The Workbench never claims a piece is policy-clean. WeCan never decides what the builder should build.
- Reasoning never overrides policy. A persuasive answer to "why" cannot admit a dependency the policy blocks. The reasoning block is displayed; it is never an input to the policy decision.

This keeps the split already written into the Builder OS canon: WeCan owns what is admissible, the builder owns intent. One difference from that canon is recorded on purpose: the canon has WeCan eliciting intent. Here the Workbench prepares the builder first, and WeCan's own questions then encode what the builder decided. WeCan still asks; it no longer has to start from nothing.

## D4. Reconciliation statuses

Decided 2026-12-24.

Every piece in a brief gets exactly one primary status. When more than one applies, the most serious wins, in this order, and the others are listed beside it.

| Status | Meaning | What WeCan does |
|---|---|---|
| `blocked` | The catalog lists it as blocked, or its source belongs to an excluded organization | Hard stop for a dependency. It must be removed or replaced. |
| `unmatched_dependency` | Meant as a dependency but not found in the catalog | Hard stop for a policy-clean label until a person reviews it or removes it. |
| `rule_conflict` | Breaks one of the builder's own rules (keep it local, open only, nothing paid) | Shown with the rule it breaks. The builder changes the rule or the piece. |
| `matched_advisory` | In the catalog, eligible, and carrying an origin advisory | Never picked by default. Needs an explicit acknowledgement. |
| `matched_under_review` | In the catalog and eligible, but human review is not finished | Shown as not fully vetted. Needs an explicit acknowledgement. |
| `matched_eligible` | In the catalog and eligible for a generated stack | May be used. |
| `reference_only` | A paper, guide, dataset or other reading, or a catalog dataset | May appear in the spec as a reference. Never enters a package manifest. |
| `reasoning_gap` | A reasoning question is unanswered or left open | Shown before any constitution is written. Does not block a starter. |

`rule_conflict` is the builder's rule, not dependency policy, so it does not by itself stop a policy-clean label. It is shown first among the warnings because only the builder can resolve it.

## D5. The policy-clean rule

Decided 2026-12-24.

A brief's dependencies are labelled policy-clean only when all of these hold:

1. The exclusion policy loaded. If it did not, nothing is labelled policy-clean.
2. No dependency is `blocked`.
3. No dependency is `unmatched_dependency`.
4. Every `matched_advisory` and `matched_under_review` dependency has an explicit acknowledgement from the builder.
5. There is at least one dependency. A brief with none says so instead of claiming to be clean.

Policy-clean describes dependency policy only. It does not mean the project is complete, safe or verified. Only a ship receipt with a passing enforcement report may say verified.

## D6. Matching a piece to the catalog

Decided 2026-12-24.

In order, stopping at the first that applies:

1. Canonical address: the piece's address against the catalog entry's repository, registry and home page addresses, after lower-casing the whole address and dropping `www.`, a trailing slash, a trailing `.git`, the query and the fragment.
2. Exact name: the piece's title against the catalog entry's name, ignoring case, only when exactly one entry has that name.
3. Otherwise unmatched. There is no fuzzy matching. A near miss is shown to a person, never guessed.

## D7. Limits every consumer enforces

Decided 2026-12-24.

These sit outside the JSON Schema because the schema cannot express them, and every consumer applies them before reading anything:

- A file is at most 262,144 bytes (256 KB).
- Objects and arrays nest at most 8 levels.
- The keys `__proto__`, `constructor` and `prototype` are rejected anywhere in the file.
- Every piece's `source_id` is unique within the brief. Acknowledgements and reconciliation rows are keyed by it, so two pieces sharing one could be acknowledged together with a single tick. Added 2026-12-24 after review: a reproduced case turned two advisory dependencies policy-clean with one acknowledgement.
- Consumers read fields by an allowlist into fresh objects. They never merge the file into existing state.
- Every address must be `https`. Consumers do not fetch the addresses in a brief and show only their domain.
- All text in a brief is untrusted. It is displayed as text, never as markup, and is never placed where an agent would read it as instructions.

## D8. Notes stay out unless the builder puts them in

Decided 2026-12-24.

The Workbench leaves the builder's notes and learning reflections out of the handoff unless the builder ticks "Include my notes". The file stays on the builder's device until they choose to open it somewhere. WeCan reads it in the browser and sends none of it to its server.

## D9. Release order

Decided 2026-12-24.

The Workbench export ships first. The WeCan import ships second, behind `PUBLIC_HANDOFF_IMPORT`, which is off unless set to `on`. Turning the import on, or removing the export button, needs no data migration and leaves both products working on their own.

## D10. Text a builder adopts

Decided 2026-12-27.

The project name, goal, reason and definition of success may fill in WeCan's first step. They appear in full, in boxes the builder can edit, with a line saying these words become instructions for their AI. They reach a generated file only after the builder moves on from that step. Characters that hide or reorder text are removed first, so what the builder reads is all there is.

Nothing else from a brief is ever placed in a generated file: not notes, piece titles, the written plan, open questions or custom rules. This is the one exception to the last line of D7, and it exists because the builder has read the words and made them their own.

## D11. A plan may travel in a link

Decided 2026-12-28.

A producer may hand a brief over in the address of the consumer's page, after `#plan=`. Browsers do not send that part of an address to a server. What follows is `1.` and then the brief's JSON as UTF-8, compressed with `deflate-raw`, in base64url without padding. Nothing may follow the end of the compressed data, and a consumer refuses a link where something does. Some engines ignore such bytes, so a consumer checks for them itself. The `1` is the version of the link form. The brief itself is still `aiw.handoff/1.x`.

- What follows `#plan=` is at most 16,000 characters. Unpacked, it is at most the 262,144 bytes of D7. A consumer counts while it unpacks and stops at the limit, because a short link can hold a very large file.
- A producer never puts notes or `source_brief_markdown` in a link. Those travel only in a file.
- The link stays in the browser's own history, and may be copied to other devices by the browser. No page can remove it. A producer says so before the builder presses the button, and offers a file beside it.
- A consumer takes the brief out of the address before it does anything else, and then treats it exactly like a file from a stranger: D7, D8 and D10 all apply. It says that the plan came in a link.
- The file stays. It is the choice when a plan is too big, has notes, or the browser cannot make or read a link.

Why: a builder should not have to save a file, find the other site and find the file again. A server or a shared login would break the promise that plans are not uploaded.

`fixtures/links.json` holds good and bad links that every consumer must accept or refuse.
