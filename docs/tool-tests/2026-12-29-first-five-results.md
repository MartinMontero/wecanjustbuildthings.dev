# Results: first five tools

Run on 29 December 2026, inside sealed Linux containers. The exact files are in the
[download list](2026-12-29-first-five-downloads.md) and the test programs are in [rig/](rig/).

**No tool passes as it comes.** Four can be used without reaching any of the five companies, once they
are set up correctly. Promptfoo cannot, because OpenAI now owns it and it reports to its own servers
even with tracking switched off.

| Tool | As it comes, with an OpenAI key present | Every model switched | Model switched, tracking off | Under the policy |
|---|---|---|---|---|
| Aider 0.86.2 | Your prompt goes to OpenAI | Nothing to the five | Nothing to the five | Needs a lockdown recipe |
| Browser Use 1.0.12 | Not OpenAI directly. Needs a Browser Use account and its cloud | Nothing to the five, but pages visited and the final answer go to PostHog | Only the model and the page it was told to open | Needs a lockdown recipe |
| Mem0 2.2.1 | The memories themselves go to OpenAI | Nothing to the five | Only the model | Needs a lockdown recipe |
| Haystack 3.6.0 | Your prompt goes to OpenAI | Nothing to the five | Only the model | Needs a lockdown recipe |
| Promptfoo 0.128.0 | Your prompt goes to OpenAI | Usage reports go to Promptfoo, which is OpenAI | **Still reports to Promptfoo** | Keep out |

PostHog is a usage-tracking company. It is not one of the five.

## How it was done

Each tool ran with no way out to the internet. Every name it looked up was answered by a recorder,
which wrote down the address and what was sent. Connections to bare number addresses were caught too.
A probe run first proved that the recorder sees both kinds. A stand-in model answered in place of a
real one. Marked words, such as `CANARY-MEMORY`, were put into prompts, memories and pages, so that
they could be spotted in anything that left.

## Aider 0.86.2 (Apache-2.0)

- With only an OpenAI key set, it picks an OpenAI model and sends the prompt there.
- With the model switched, only the stand-in model received the prompt.
- It also contacts PyPI for updates and GitHub for a price list. With `--no-check-update` and
  `--analytics-disable`, it still fetched the price list from GitHub.
- Usage tracking is off until you agree, and about one new user in ten is asked. **`--yes-always`
  answers yes for you**, and that happened in one of our runs. The reports held commands, token counts
  and system details, with the model's name removed. No marked words were in them.
- Its last release was in February 2026. On the day of the test, 19 of its 108 files had published
  security warnings, including Aider itself.

## Browser Use 1.0.12 (MIT)

- As it comes, it needs a Browser Use key, and it runs both the model and the browser in their cloud.
  Its own code names OpenAI models behind some of the models it sells (`bu-fast`, `bu-smart`). It does
  not say what is behind the default, `bu-4.0`. That cannot be checked from outside.
- With your own model and browser, it reached nobody but the model, the page and PostHog.
- **That PostHog report included the address of the page visited and the agent's final answer.** The
  part of the address after `?` was left out. The task was not sent, only its length. The tool does
  announce this in its log when it starts.
- `ANONYMIZED_TELEMETRY=false` stopped it completely.

## Mem0 2.2.1 (Apache-2.0)

- As it comes, it sends every memory and every search to OpenAI.
- **It uses two models, and both must be switched.** With only the chat model switched and an OpenAI
  key present, the memory still went to OpenAI. With no key present it stopped with an error.
- Usage tracking is on by default and goes to PostHog. The reports held system details and which parts
  were in use. No marked words were in them. It also fetches a notices file from GitHub.
- `MEM0_TELEMETRY=False` stopped both.

## Haystack 3.6.0 (Apache-2.0)

- Its OpenAI component calls OpenAI unless it is given another address.
- Usage tracking is on by default and goes to PostHog. It includes the model's name and **the names you
  give to the parts of your pipeline**, so a revealing name would be sent. The prompt was not.
- `HAYSTACK_TELEMETRY_ENABLED=False` stopped it.
- **Five parts choose an OpenAI model on their own** when you don't name one: `QueryExpander`,
  `LLMRanker`, `LLMEvaluator`, `FaithfulnessEvaluator` and `ContextRelevanceEvaluator`. We ran three of
  them with an OpenAI key present, and each one called OpenAI.

## Promptfoo 0.128.0 (MIT)

- The README inside the package says "Promptfoo is now part of OpenAI."
  OpenAI [announced the purchase](https://openai.com/index/openai-to-acquire-promptfoo/) in March 2026.
- By default it reports to `a.promptfoo.app` and `r.promptfoo.app`: a lasting ID, the number of tests,
  the results, and which AI companies you use.
- **With `PROMPTFOO_DISABLE_TELEMETRY=1` it still sends one report on each run**, saying that tracking is
  off. It carries the lasting ID and system details. The code does this on purpose
  (`recordTelemetryDisabled`).
- With an OpenAI key present, its built-in grader sends answers to OpenAI even when the model being
  tested is somewhere else.
- Its safety-testing command would not start without a work email address, unless its online generation
  was switched off.
- It might be made safe by blocking its servers from outside the tool. That was not tried.

## Reading the code: Browser Use, Mem0 and Haystack

Done later the same day, for these three only.

- **The tools' own code.** We listed every line that opens a connection and read where each one leads.
- **The packages they need.** We did the same for the lines that open connections, and searched every
  installed file, compiled ones included, for addresses of the five.

| Where | What can reach one of the five | How it is closed |
|---|---|---|
| OpenAI's `openai` library, in all three | `api.openai.com` when no address is given. Regional addresses and sign-in addresses, only if a program asks for them | `OPENAI_BASE_URL`, the address in the program, and the hosts file for the main ones |
| Mem0 | Its `openai` setting falls back to OpenAI. Its `xai` setting calls `api.x.ai`. Its `oracledb` setting uses an Oracle database | Use `lmstudio`, which falls back to your own computer. Don't pick the other two |
| Haystack | The five parts named above, and every part with OpenAI in its name | `OPENAI_BASE_URL` covers them all |
| Browser Use | `ChatOpenAI` with no address. A model named as text, such as `openai:...` | `OPENAI_BASE_URL` covers both |
| `pydantic_ai`, inside Browser Use | Can use OpenAI, ChatGPT, xAI and Meta models if a program picks one | Not picked. The hosts file blocks the main addresses |
| `tiktoken`, inside Browser Use | Fetches files from OpenAI's storage at `openaipublic.blob.core.windows.net`. Only for OpenAI voice and search models | Not used by the agent. The hosts file blocks it |

Other doors that do not lead to the five by themselves: PostHog (tracking, in all three), PyPI update
checks, GitHub (Mem0's notices), `mermaid.ink` (Haystack's drawings), Google and Amazon sign-in code, and
parts that open whatever address they are given.

## The lockdown recipes

There is one for each of the three, on the site under [Recipes](https://wecanjustbuildthings.dev/recipes/).
The exact versions tested were browser-use 1.0.12, haystack-ai 3.6.0 and mem0ai 2.2.1. We copied the files out of the finished
pages and ran them in the sealed rig, with OpenAI and other keys present, with a proxy and without.

| Tool | Following the recipe | Without it |
|---|---|---|
| Mem0 | Only the model | With only the chat model switched, the memory went to OpenAI. The hosts file alone stopped that, until there was a proxy |
| Haystack | Only the model | Parts with no model or address given called OpenAI, and a proxy got around the hosts file |
| Browser Use | The model, the page, and a harmless address on the page | The page's trackers reached four Meta and X addresses, and the usage report was sent |

We also gave Browser Use a page on `www.facebook.com`, and it refused to open it. Old settings in a `.env`
file did not undo the lockdown.

**This is what lets the three into the Catalog.** The program that guards it refuses any tool that needs
OpenAI's `openai` package or its word counter, `tiktoken`. It makes one exception: a valid lockdown recipe, plus a test on file here for
the exact version. `data/tool-tests.json` lists those tests. When a new version comes out, the check fails
until that version has been tested or the tool is taken out.

The records of those runs are in [evidence/](evidence/). After a review, we ran all six again from the
finished pages so that each record also holds the version, the fingerprints of the files and how the
program ended. The check compares the fingerprints with the recipe page and reads the raw log itself.

A second review led to one more round on 30 December (UTC). Each record now also lists every installed
package and the proxy setting. The test page for Browser Use gained six trackers that the hosts file does
not name: `t.co`, `analytics.twitter.com`, `pixel.facebook.com`, `www.instagram.com`, `s.en25.com` and
`eu.oraclecloud.com`. **With the recipe as it was, all six were contacted.** The recipe now tells the browser
that none of the companies' addresses exist, and none was contacted, with a proxy or without. Haystack's
ranker and evaluator joined the recorded runs. Mem0 was given a message with a link to a picture on
Instagram, and did not open it.

## What was not covered

- **Aider's and Promptfoo's code was not read.** Their files were searched for addresses belonging to the
  five, and the usage-tracking code was read. That is less than the policy asks for.
- **For the other three, we read the lines that open connections, not every line.** An address put
  together from pieces while a program runs could be missed. The sealed runs are the check on that.
- Mem0's connectors to more than 20 outside databases need extra packages. Those were not installed, read
  or run. The same goes for Haystack's add-ons.
- Addresses for OpenAI, xAI and Meta models are present in most of these tools, as choices you can pick.
  None was contacted unless the tool was set to use OpenAI.
- Each run was one short, ordinary use. Browser Use drove a separate Chrome-type browser, not one that it
  started itself, except in the recipe runs. Haystack was tried with six components out of many.
- Not tried: Windows or Mac, long sessions, add-ons, web interfaces, paid accounts, or replies from the
  real servers, which could change what a tool does next.
- A new version can behave differently. These results speak only for the versions named.
