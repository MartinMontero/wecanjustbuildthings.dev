# wecan-handoff

The contract between the two halves of one pipeline.

The [AI Research Workbench](https://fire.wecanjustbuildthings.dev) is the hearth. It is where a builder learns how the fire works, questions what they want it for, and decides what to build. [WeCan Just Build Things](https://wecanjustbuildthings.dev) is the forge. It is where that decision meets a verified catalog and a policy that fails closed, and becomes a starter an AI developer can build from.

Between them sits a file. The builder exports it from the Workbench, keeps it on their own device, and opens it in WeCan. The same plan can also travel inside a link (decision D11). This repository defines that file so that the two products can stay separate and still trust each other. The builder stays the architect the whole way: the file proposes, WeCan checks, and the builder decides.

## What is here

- `schema/aiw.handoff-1.0.schema.json`: the JSON Schema for the brief, including the reasoning block. `schema/SHA256SUMS` holds its checksum so each product can prove its copy is current.
- `fixtures/`: example briefs, valid and invalid, with `fixtures/index.json` saying which is which and why. `fixtures/links.json` does the same for plans in links. `fixtures/starting-points.json` lists every piece the Workbench's starting points suggest. WeCan checks that each one meant to be built on is in its Catalog, and the Workbench checks that it suggests exactly these.
- `DECISIONS.md`: what was decided and why, including the reconciliation statuses and the rule for when a brief may be called policy-clean.
- `scripts/validator.mjs` (with types in `validator.d.mts`): a small, dependency-free schema checker plus the consumer limits from decision D7. Each product keeps a copy next to its copy of the schema.
- `scripts/check.mjs`: checks the schema and every fixture. It needs Node 20 or newer and nothing else.

```
node scripts/check.mjs
```

## What the handoff is not

- It is not a policy approval. A Workbench export says what the builder wants. Only WeCan's catalog and enforcement engine say what is admissible.
- It is not uploaded anywhere. Both products read and write it in the browser.
- It is not a merge of the two products. No shared login, database, catalog or website.

## Changing the contract

Open an issue that explains the change, add a fixture that shows it, and add a changelog entry here and in both products. Additive changes are a new minor version. Anything that would make an older file mean something different is a new major version.

## Licence

CC0 1.0. See `LICENSE` and decision D2.
