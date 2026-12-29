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

## What was not covered

- **The code was not read in full.** Every installed Python, JavaScript and JSON file was searched for
  addresses belonging to the five, and the usage-tracking code was read. Not every connection in every
  dependency was followed. The policy asks for that, so these results are not a full pass for anyone.
- Addresses for OpenAI, xAI and Meta models are present in most of these tools, as choices you can pick.
  None was contacted unless the tool was set to use OpenAI.
- Each run was one short, ordinary use. Browser Use drove a separate Chrome-type browser, not one that it
  started itself. Haystack was tried with one component out of many.
- Not tried: Windows or Mac, long sessions, add-ons, web interfaces, paid accounts, or replies from the
  real servers, which could change what a tool does next.
- A new version can behave differently. These results speak only for the versions named.
