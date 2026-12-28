# One voice, and a real link between WeCan and the Workbench

Date: 2026-12-27. Status: draft for Martin. Nothing here is built.

## Why

Martin's direction, 2026-12-27: WeCan is about augmented intelligence and treats
"AI" as collective intelligence. The builder is the architect and staff engineer
who directs AI agents. The focus is Promethean technology and the civic wisdom to
use it. The two sister sites need a clear link, good handoffs, and a proper place
in BuilderOS.

## What is true today

- WeCan has one link to the Workbench, at the bottom of Home, in all three languages.
- The Workbench names WeCan only in its last step, under "Export handoff for WeCan".
  It saves a file. There is no link to WeCan there; the builder has to find the site,
  then find the file.
- Nothing goes back. If WeCan blocks a piece, the builder is not sent anywhere to find another.
- The Workbench already tells the Prometheus story, and says "AI should make people
  more capable, and leave people in charge". WeCan says neither.
- The Workbench README still says "no coding background required", and its AI brief
  says "I do not read or write code".
- The BuilderOS canon (`docs/canon/triad-canon.md`) covers WeCan, Holmes and Alfred.
  The Workbench is not in it.

## Part 1. One voice

Three ideas, in this order, on both sites:

| Idea | Proposed words |
|---|---|
| Collective intelligence | "What we call AI is built from what people have written, made and shared. We treat it as collective intelligence: something to draw on together, and to answer to each other for." |
| Augmented, not replaced | "It should make people more capable, and leave people in charge." |
| Fire and wisdom | "Fire was only safe once people learned to share it well. The tools are here. The wisdom to use them is civic work." |

Where on WeCan: the line above the Home title becomes "Augmented intelligence ·
open source · community-owned", a new first section under "The thinking behind it"
holds the three ideas, and How it works opens with the builder's role. The words "AI
agent" stay wherever we mean the software.

**About the attached analysis.** It is a good source of themes, and this is written
as our point of view, not as proven fact. Its research claims and the Holly Herndon
quotes come to us second-hand. Any that go on the site must first be checked at the
original source, as the repo's rules require. Its passages about OpenAI stay out.

## Part 2. The link

### One journey, said the same way on both sites

`Learn and plan at the Workbench` → `Check and blueprint at WeCan` → `Build with your agent`

A thin strip on the Workbench's Build pages and WeCan's Build page shows this path
and marks where you are.

### Handing over a plan

1. **In the link itself (suggested).** The Workbench button becomes "Check this plan
   at WeCan". The plan is packed into the part of the address after `#`, which
   browsers never send to a server. WeCan opens on its check screen, reads the plan
   and removes it from the address. One click, no file, and still nothing uploaded.
2. **Talking between two open tabs.** Neater, but WeCan's security setting
   (`Cross-Origin-Opener-Policy: same-origin`) blocks it, and loosening that is not worth it.
3. **A shared account or database.** Works across devices, but it would store
   people's plans on a server. That breaks a promise both sites make.

Rules for option 1:

- The file stays as a second choice, and is used when a plan is too big for a link.
- WeCan treats a plan from a link exactly like a file from a stranger: same size limit,
  same checks, nothing carried until the builder says so, and saved work is never
  replaced without asking.
- Notes stay out unless the builder ticks the box. If they are included, use the file,
  because a link can be left behind in browser history.
- This needs a new contract decision (D11). The plan format does not change.

### Coming back

- Beside each blocked or unknown piece, WeCan offers "Find another at the Workbench".
- Where a reasoning question was left open, WeCan offers "Think this through at the Workbench".
- A full return file (`wecan.reconciliation/1.0`, a name the contract already
  reserves) waits until these links have been used by real people.

### Links people can find

- WeCan: in Learn, in Home's opening for people with no plan yet, in Build's first
  choice, and in the footer.
- Workbench: on Start, in the last Build step, and in the footer.
- The Workbench is in English only. Spanish and Arabic links keep saying so.

## Part 3. BuilderOS

Proposed place for the Workbench in the canon: **learn and decide**, before WeCan's
**check and blueprint**. The contract's decision D3 already splits the work this way.
Holmes and Alfred keep their roles. The canon is Martin's, so its text changes only
with his approval, and then in every copy.

## Not goals

- No shared login, database or tracking between the sites.
- No AI calls from either site.
- No merging of the two designs. Each keeps its own look.

## What would make this a failure

- A plan looks approved before WeCan has checked it.
- Someone's private notes end up in a link.
- The philosophy pushes the main button off the first screen.

## Order of work

1. Shared voice on WeCan (one pull request).
2. WeCan learns to read a plan from a link (one pull request, ships first and changes nothing visible).
3. The Workbench gets the new button, links, path strip and wording (its own repo).
4. WeCan's links back, and its path strip.
5. The canon.

Each gets its own plan and preview. Suggested timing: after the Catalog stage, except
step 1, which can go sooner.

## Questions for Martin

1. Is the plan-in-the-link approach right?
2. Are the three proposed statements in your voice? Change any words you like.
3. By "BuildOS" do you mean BuilderOS (WeCan, Holmes, Alfred, GooseClaw)? This assumes yes.
4. `CLAUDE.md` still says "end users are NON-DEVELOPERS". May it change to "builders
   who direct AI agents, whatever their background"? Plain language stays a rule.
