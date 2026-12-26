# WeCan redesign: a sister site to the workbench

Date: 2026-12-26. Status: approach and design approved by Martin in chat.

## Intent

wecanjustbuildthings.dev should be as clear and guided as the AI Research
Workbench (fire.wecanjustbuildthings.dev), in its look, structure and user flow.
Our reading of why: the two sites should feel like one journey. People learn and
plan at the workbench, then check and build at WeCan.

## Goals

- One obvious path from arriving to leaving with something an AI agent can build.
- Five destinations in place of nine sidebar groups.
- A plan checked by the import screen carries on into Build Studio.
- Calm pages: the main point first, details open on demand.

## Not goals

- No new look for the workbench, and no change to its code in this project,
  except a link to WeCan if one is missing (its own change, in its own repo).
- No change to policy rules, enforcement, catalog data, sign-in or the admin pages.
- No new languages, no new runtime dependencies, no AI calls from the site.

## What would make this a failure

- An existing address stops working.
- WeCan loses its own identity, or people cannot tell which site they are on.
- Substance is deleted to make pages look simpler.
- A checked plan looks safer than the policy says it is.
- Spanish or Arabic falls behind English on a page this project changes.

## Approaches considered

1. **Sister sites (chosen).** Same layout, menu style, step-by-step flow and
   pacing as the workbench. WeCan keeps its green, its lettering and its stamp.
2. **Twins.** WeCan also takes the workbench's blue and lettering. More uniform,
   but WeCan loses its identity.

## Design

**Menu.** Start, Learn, Catalog, Check, Build. A side rail on computers and a
bottom bar on phones. Every current page keeps its address. Guides, the method,
the build flow, recipes and policies sit under Learn.

**Home.** One promise, one main button ("Start building"), and a picture of how
you, your AI and WeCan work together. Below: what you leave with, how the checks
protect you, and a few starting points. Existing substance stays, opened on demand.

**Build.** One path: Describe, Blueprint, Build it. The first choice is "Start
fresh" or "Bring a plan from the workbench". A checked plan fills in the first
step. Blocked pieces never carry over, and unmatched pieces and warnings stay visible.

**Catalog.** Starts from what someone needs to do, with shorter lists, and
filters tucked away on phones.

**Links both ways.** Each site points to the other at the right moment.

**Wording.** "Open-source fabrication" becomes "Open-source agentic development"
in English, Spanish and Arabic. The tool named "fabricate" and internal rules
such as "zero fabrication", meaning never make things up, stay as they are.

## Constraints

- The rules in CLAUDE.md and RECIPE.md hold. `gate.ps1` must pass before any
  stage is called done.
- Astro, Starlight and Svelte stay. Changes use Starlight's supported extension points.
- Light and dark modes, right-to-left Arabic, keyboard use and the existing
  accessibility and speed budgets all hold.
- This replaces the "no IA changes" non-goal in DESIGN.md section 9, on the
  owner's approval of the five-destination menu.

## Delivery

1. Clickable mockups of Home and Build, shown to Martin before site code changes.
2. Stages, each with its own preview: menu and Home, Build, Catalog, the rest.
3. Nothing merges to `main`, which deploys by itself, until Martin approves it.

## Left to the builder

Exact spacing, icons, component boundaries, and the wording of small labels,
within the rules above.
