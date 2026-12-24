<script lang="ts">
  /**
   * HandoffImport — reads an `aiw.handoff/1.x` brief from the AI Research
   * Workbench and shows the reconciliation, and nothing more. It generates no
   * starter and does not prefill Build Studio yet (contract Part IX.2 slice).
   *
   * Privacy and safety (contract DECISIONS.md D7):
   *   - the file is read in the browser with File.text(); its contents are never
   *     sent anywhere. The only requests are the two static files Build Studio
   *     already loads, /catalog.json and /policy.json. Nothing reaches /api/*.
   *   - every piece of brief text is rendered with {...} text interpolation,
   *     never {@html}, and brief addresses are shown as a domain, never linked
   *     or fetched.
   *   - policy gates and reasoning gaps are drawn as separate sections with
   *     different edges, so a reasoning gap never reads as a policy result.
   *
   * Mounted only when PUBLIC_HANDOFF_IMPORT=on (HandoffImportGate.astro).
   * Strings: English only for now; es/ar wait for the translation ledger
   * before the flag is turned on (the house Record<Lang,…> shape is kept).
   */
  import { tick } from 'svelte';
  import Receipt from './Receipt.svelte';
  import { parseHandoff, HANDOFF_LIMITS, type Handoff } from '../lib/handoff/schema.ts';
  import { reconcile, type CatalogItem, type ReconciliationReport, type ReconcileStatus, type ReasoningField, type ReportLabel } from '../lib/handoff/reconcile.ts';
  import type { ExcludedOrg, ProviderSignals } from '../../enforcement/types.ts';

  let { lang: initialLang = 'en' }: { lang?: string } = $props();
  type Lang = 'en';
  const STR: Record<Lang, {
    head: string; intro: string; pick: string; reading: string; again: string; refused: string;
    labels: Record<ReportLabel, [ok: 'ok' | 'warn' | 'danger' | 'pending', title: string, action: string]>;
    from: (name: string, date: string) => string; notesIn: string; notesOut: string; libraryCount: (n: number) => string;
    goal: string; good: string; decides: string; rulesHead: string; rules: Record<'local_only' | 'open_only' | 'free_only', string>; noRules: string;
    gatesHead: string; gatesIntro: string; refsHead: string; refsIntro: string; noGates: string;
    status: Record<ReconcileStatus, string>; why: Record<ReconcileStatus, string>;
    inCatalog: (name: string, v: string) => string; byName: string; ambiguous: string; blockedCatalog: (detail: string | null) => string;
    blockedOwner: (owner: string) => string; blockedEndpoint: (host: string) => string; breaks: (rules: string) => string;
    ack: (title: string) => string; ackAdvisory: string; ackReview: string; yourNote: string; also: (s: string) => string;
    roles: Record<Handoff['pieces'][number]['role'], string>;
    reasonHead: string; reasonIntro: string; noReasonGaps: string; unanswered: Record<ReasoningField, string>; openQ: string;
    gapsHead: string; gapsIntro: string; planHead: string; planNote: string; unknown: (n: number) => string;
    next: string; checkedAgainst: (n: number, policyDate: string | null) => string; catalogLink: string;
  }> = {
    en: {
      head: 'Bring a brief from the AI Research Workbench',
      intro: 'If you planned this build in the Workbench, the hearth where you learn how the fire works and decide what to build, open its handoff file here. WeCan checks every piece against its catalog and its policy and shows you what it found. The file is read in your browser and nothing in it is sent to our server. Nothing is built yet: you stay the architect and decide what happens next.',
      pick: 'Choose a handoff file (it ends in .handoff.json)',
      reading: 'Checking your brief against the catalog…',
      again: 'Open a different file',
      refused: 'This file could not be read as a handoff',
      labels: {
        policy_clean: ['ok', 'Every dependency in this brief is policy-clean', 'Policy-clean means the dependencies pass WeCan’s policy. It does not mean the project is finished, safe or verified. Only a passing enforcement run in your starter can say verified.'],
        needs_review: ['warn', 'Some dependencies need a person to look at them', 'Nothing here is called policy-clean until every dependency is in the catalog and every warning below is acknowledged or removed.'],
        blocked: ['danger', 'This brief has a dependency the policy blocks', 'A blocked dependency must be removed or replaced. No reasoning in the brief can let it in.'],
        no_dependencies: ['pending', 'This brief has nothing to install yet', 'Every piece is something to read or a source of data. Add the software you want to build on in the Workbench, or choose it in Build Studio below.'],
        policy_unavailable: ['warn', 'The policy did not load, so nothing is called policy-clean', 'Reload the page to try again. The pieces are listed below, but none of them has been checked against the policy.'],
        catalog_unavailable: ['warn', 'The catalog did not load, so no piece could be matched', 'Reload the page to try again. Until the catalog loads, every dependency counts as unmatched.'],
      },
      from: (name, date) => `“${name}”, exported from the Workbench on ${date}`,
      notesIn: 'Your notes are included.', notesOut: 'Your notes were left out.',
      libraryCount: (n) => `The Workbench library held ${n.toLocaleString('en')} items.`,
      goal: 'Goal', good: 'What good looks like', decides: 'A person always decides',
      rulesHead: 'Your rules', rules: { local_only: 'Keep it on my own computer', open_only: 'Only open tools', free_only: 'Nothing paid' }, noRules: 'No rules switched on.',
      gatesHead: 'Policy gates', gatesIntro: 'Pieces meant to be built on or called: the software and models that could end up in your starter. These are checked against the catalog and the exclusion policy, and only these decide whether the brief is policy-clean.',
      refsHead: 'References and data', refsIntro: 'Papers, guides, examples and data. They can be cited in your spec. They never go into a list of software to install.',
      noGates: 'No pieces in this brief are meant to be installed.',
      status: {
        blocked: 'Blocked', unmatched_dependency: 'Not in the catalog', rule_conflict: 'Breaks your rules', matched_advisory: 'In the catalog, with a warning',
        matched_under_review: 'In the catalog, review not finished', matched_eligible: 'In the catalog', reference_only: 'Reference only', reasoning_gap: 'Open question',
      },
      why: {
        blocked: 'It must be removed or replaced before a starter can include it.',
        unmatched_dependency: 'WeCan has not checked it, so it cannot be called policy-clean. A person needs to review it, or you can remove it or pick a catalog tool instead.',
        rule_conflict: 'It breaks a rule you set. Change the rule or the piece. This is your rule, not WeCan’s policy.',
        matched_advisory: 'It passes the policy but comes from an organization the policy watches. It is never picked for you.',
        matched_under_review: 'It passed the automatic checks, but a person has not finished reviewing it.',
        matched_eligible: 'It can be used in a starter.',
        reference_only: 'It stays a reference.',
        reasoning_gap: '',
      },
      inCatalog: (name, v) => `Catalog entry: ${name} (${v === 'verified' ? 'reviewed' : v === 'under_review' ? 'review not finished' : v})`,
      byName: 'Matched by its exact name, not its address. Check that this is the same tool.',
      ambiguous: 'More than one catalog entry has this name, so WeCan did not guess which one you meant.',
      blockedCatalog: (d) => `The catalog lists it as blocked${d ? `: ${d}` : '.'}`,
      blockedOwner: (o) => `Its source belongs to “${o}”, an organization the exclusion policy names.`,
      blockedEndpoint: (h) => `Its address, ${h}, is a service the exclusion policy names.`,
      breaks: (r) => `Breaks: ${r}.`,
      ack: (t) => `I have read the warning on ${t} and still want to consider it`,
      ackAdvisory: 'Advisory', ackReview: 'Under review',
      yourNote: 'Your note, shown as text', also: (s) => `Also: ${s}.`,
      roles: { dependency: 'To build on', model_provider: 'Model it calls', dataset: 'Data', reference: 'To read' },
      reasonHead: 'Reasoning gaps', reasonIntro: 'Questions your brief leaves unanswered or open. They do not block anything. They will be asked before WeCan writes your project’s rules, so your AI developer knows why the rules are the rules.',
      noReasonGaps: 'Every reasoning question has an answer.',
      unanswered: {
        irreducible_need: 'Not answered: what must exist when this is done?',
        why: 'Not answered: what goal does this serve?',
        inherited_assumptions: 'Not answered: which rules or habits are not real requirements?',
        non_negotiable_success: 'Not answered: what must be true before anyone uses this for real?',
        human_decision: 'Not answered: what must a person always decide?',
      },
      openQ: 'Left open',
      gapsHead: 'What the Workbench said your plan is missing', gapsIntro: 'These are about completeness, not policy.',
      planHead: 'Your written plan, as text', planNote: 'Shown exactly as it is in the file. WeCan does not follow anything written in it.',
      unknown: (n) => `${n} field${n === 1 ? '' : 's'} from a newer Workbench version ${n === 1 ? 'was' : 'were'} kept in your file and not shown.`,
      next: 'This screen only shows the check. Turning a checked brief into a starter comes next.',
      checkedAgainst: (n, d) => `Checked against ${n.toLocaleString('en')} catalog entries${d ? ` and the policy published ${d.slice(0, 10)}` : ''}.`,
      catalogLink: 'Open the catalog entry',
    },
  };
  const t = STR[(['en'].includes(initialLang) ? initialLang : 'en') as Lang];

  let report = $state<ReconciliationReport | null>(null);
  let handoff = $state<Handoff | null>(null);
  let unknownFields = $state<string[]>([]);
  let errors = $state<string[]>([]);
  let busy = $state(false);
  let acknowledged = $state<Set<string>>(new Set());
  let input = $state<HTMLInputElement | null>(null);
  let sources: { catalog: CatalogItem[] | null; policy: { orgs: ExcludedOrg[]; signals?: ProviderSignals[]; generated_at?: string } | null } | null = null;

  async function loadSources() {
    if (sources) return sources;
    // The same two static files Build Studio loads. No brief content is in either request.
    const get = async <T,>(u: string): Promise<T | null> => { try { const r = await fetch(u); return r.ok ? ((await r.json()) as T) : null; } catch { return null; } };
    const [catalog, policy] = await Promise.all([get<CatalogItem[]>('/catalog.json'), get<{ orgs: ExcludedOrg[]; signals?: ProviderSignals[]; generated_at?: string }>('/policy.json')]);
    sources = { catalog: Array.isArray(catalog) ? catalog : null, policy };
    return sources;
  }

  function run() {
    if (!handoff || !sources) return;
    report = reconcile({ handoff, catalog: sources.catalog, policy: sources.policy, acknowledged });
  }

  async function onFile(e: Event) {
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    errors = []; report = null; handoff = null; unknownFields = []; acknowledged = new Set();
    if (!file) return;
    if (file.size > HANDOFF_LIMITS.maxBytes) { errors = ['The file is larger than 256 KB, so it was not read.']; return; }
    busy = true;
    try {
      const parsed = parseHandoff(await file.text());
      if (!parsed.ok) { errors = parsed.errors; return; }
      handoff = parsed.handoff;
      unknownFields = parsed.unknownFields;
      await loadSources();
      run();
    } finally {
      busy = false;
    }
  }

  function toggleAck(id: string, on: boolean) {
    const next = new Set(acknowledged);
    if (on) next.add(id); else next.delete(id);
    acknowledged = next;
    run();
  }

  async function reset() {
    report = null; handoff = null; errors = []; unknownFields = []; acknowledged = new Set();
    await tick(); // the file picker mounts again once the report is cleared
    if (input) { input.value = ''; input.focus(); }
  }

  const tone = (s: ReconcileStatus) => (s === 'blocked' ? 'bad' : s === 'unmatched_dependency' || s === 'rule_conflict' || s === 'matched_advisory' || s === 'matched_under_review' ? 'warn' : 'ok');
  const internal = (href: string) => (/^\/[a-z0-9/_-]*\/?$/i.test(href) ? href : null);
  const gates = $derived(report ? report.pieces.filter((p) => p.status !== 'reference_only') : []);
  const refs = $derived(report ? report.pieces.filter((p) => p.status === 'reference_only') : []);
  const noteOf = (id: string) => handoff?.pieces.find((p) => p.source_id === id)?.notes;
  const ruleWords = $derived(handoff ? (Object.keys(t.rules) as (keyof typeof t.rules)[]).filter((k) => handoff!.rules[k]).map((k) => t.rules[k]) : []);
</script>

<section class="handoff" aria-labelledby="handoff-head">
  <h2 id="handoff-head">{t.head}</h2>
  <p>{t.intro}</p>

  {#if !report}
    <label class="pick">
      <span>{t.pick}</span>
      <input bind:this={input} type="file" accept="application/json,.json" onchange={onFile} disabled={busy} />
    </label>
  {/if}

  <div aria-live="polite">
    {#if busy}
      <Receipt status="pending" title={t.reading} />
    {/if}
    {#if errors.length}
      <Receipt status="warn" title={t.refused} action={errors.join(' ')} />
    {/if}

    {#if report && handoff}
      {@const [st, title, action] = t.labels[report.label]}
      <Receipt status={st} {title} {action} />
      <p class="meta">{t.checkedAgainst(report.catalog.entries, report.policy.generated_at)}</p>

      <div class="project">
        <h3>{t.from(handoff.project.name, (handoff.provenance?.exported_at ?? handoff.created_at).slice(0, 10))}</h3>
        <dl>
          <dt>{t.goal}</dt><dd>{handoff.project.goal}</dd>
          {#if handoff.project.success_definition}<dt>{t.good}</dt><dd>{handoff.project.success_definition}</dd>{/if}
          {#if handoff.project.human_decision}<dt>{t.decides}</dt><dd>{handoff.project.human_decision}</dd>{/if}
          <dt>{t.rulesHead}</dt><dd>{ruleWords.length ? ruleWords.join(' · ') : t.noRules}</dd>
        </dl>
        <p class="meta">
          {handoff.provenance?.notes_included ? t.notesIn : t.notesOut}
          {#if handoff.provenance?.library_items != null} {t.libraryCount(handoff.provenance.library_items)}{/if}
        </p>
      </div>

      <section class="gates" aria-labelledby="handoff-gates">
        <h3 id="handoff-gates">{t.gatesHead}</h3>
        <p class="meta">{t.gatesIntro}</p>
        {#if gates.length === 0}<p>{t.noGates}</p>{/if}
        <ul class="rows" role="list">
          {#each gates as p (p.source_id)}
            <li class="row row--{tone(p.status)}">
              <span class="row__head">
                <span class="row__name">{p.title}</span>
                <span class="row__meta">{t.roles[p.role]} · {p.domain}</span>
                <span class="row__tag tag--{tone(p.status)}">{t.status[p.status]}</span>
              </span>
              <span class="row__why">{t.why[p.status]}</span>
              {#if p.blocked?.by === 'catalog'}<span class="row__why">{t.blockedCatalog(p.blocked.detail)}</span>{/if}
              {#if p.blocked?.by === 'owner'}<span class="row__why">{t.blockedOwner(p.blocked.owner)}</span>{/if}
              {#if p.blocked?.by === 'endpoint'}<span class="row__why">{t.blockedEndpoint(p.blocked.host)}</span>{/if}
              {#if p.rules.length}<span class="row__why">{t.breaks(p.rules.map((r) => t.rules[r]).join(', '))}</span>{/if}
              {#if p.match}
                <span class="row__why">{t.inCatalog(p.match.name, p.match.verification)}
                  {#if internal(p.match.page)} · <a href={internal(p.match.page)}>{t.catalogLink}</a>{/if}</span>
                {#if p.match.by === 'name'}<span class="row__why">{t.byName}</span>{/if}
              {/if}
              {#if p.ambiguousName}<span class="row__why">{t.ambiguous}</span>{/if}
              {#if p.also.length}<span class="row__why">{t.also(p.also.map((s) => t.status[s]).join(', '))}</span>{/if}
              {#if noteOf(p.source_id)}<span class="row__note"><strong>{t.yourNote}:</strong> {noteOf(p.source_id)}</span>{/if}
              {#if p.needsAck}
                <label class="ack">
                  <input type="checkbox" checked={p.acknowledged} onchange={(e) => toggleAck(p.source_id, (e.currentTarget as HTMLInputElement).checked)} />
                  <span>{t.ack(p.title)}</span>
                </label>
              {/if}
            </li>
          {/each}
        </ul>
      </section>

      {#if refs.length}
        <section aria-labelledby="handoff-refs">
          <h3 id="handoff-refs">{t.refsHead}</h3>
          <p class="meta">{t.refsIntro}</p>
          <ul class="rows" role="list">
            {#each refs as p (p.source_id)}
              <li class="row row--ref">
                <span class="row__head">
                  <span class="row__name">{p.title}</span>
                  <span class="row__meta">{t.roles[p.role]} · {p.domain}</span>
                  <span class="row__tag">{t.status.reference_only}</span>
                </span>
                {#if noteOf(p.source_id)}<span class="row__note"><strong>{t.yourNote}:</strong> {noteOf(p.source_id)}</span>{/if}
              </li>
            {/each}
          </ul>
        </section>
      {/if}

      <section class="reasoning" aria-labelledby="handoff-reasoning">
        <h3 id="handoff-reasoning">{t.reasonHead}</h3>
        <p class="meta">{t.reasonIntro}</p>
        {#if report.reasoning_gaps.length === 0}
          <p>{t.noReasonGaps}</p>
        {:else}
          <ul role="list">
            {#each report.reasoning_gaps as g, i (i)}
              <li>{#if g.kind === 'unanswered'}{t.unanswered[g.field]}{:else}<strong>{t.openQ}:</strong> {g.text}{/if}</li>
            {/each}
          </ul>
        {/if}
      </section>

      {#if report.completeness.length}
        <section aria-labelledby="handoff-gaps">
          <h3 id="handoff-gaps">{t.gapsHead}</h3>
          <p class="meta">{t.gapsIntro}</p>
          <ul role="list">{#each report.completeness as g, i (i)}<li>{g.why}</li>{/each}</ul>
        </section>
      {/if}

      {#if handoff.source_brief_markdown}
        <details class="plan">
          <summary>{t.planHead}</summary>
          <p class="meta">{t.planNote}</p>
          <pre>{handoff.source_brief_markdown}</pre>
        </details>
      {/if}

      {#if unknownFields.length}<p class="meta">{t.unknown(unknownFields.length)}</p>{/if}
      <p class="meta">{t.next}</p>
      <button type="button" class="again" onclick={reset}>{t.again}</button>
    {/if}
  </div>
</section>

<style>
  .handoff { display: flex; flex-direction: column; gap: var(--space-sm); margin: var(--space-md) 0 var(--space-lg); }
  .handoff h2, .handoff h3 { margin: 0; }
  .pick { display: flex; flex-direction: column; gap: var(--space-2xs); }
  .pick > span { font-weight: var(--weight-bold); font-size: var(--step--1); color: var(--ink); }
  .pick input { min-block-size: 2.75rem; font: inherit; font-size: max(16px, 1rem); color: var(--ink); }
  .meta { color: var(--ink-soft); font-size: var(--step--1); margin: 0; }
  .project dl { display: grid; grid-template-columns: minmax(0, max-content) minmax(0, 1fr); gap: var(--space-3xs) var(--space-sm); margin: var(--space-2xs) 0; }
  .project dt { font-weight: var(--weight-bold); color: var(--ink); }
  .project dd { margin: 0; overflow-wrap: anywhere; }
  @media (max-width: 40rem) { .project dl { grid-template-columns: minmax(0, 1fr); } .project dd { margin-block-end: var(--space-2xs); } }
  section { display: flex; flex-direction: column; gap: var(--space-2xs); }

  /* Policy gates: solid edges, coloured by verdict — icon-free, so the word always carries the meaning. */
  .rows { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-2xs); }
  .row {
    display: grid; gap: var(--space-3xs); padding: var(--space-2xs) var(--space-sm);
    border: 1px solid var(--edge); border-inline-start: 2px solid var(--ok-edge); border-radius: var(--radius); background: var(--surface);
  }
  .row--warn { border-inline-start-color: var(--warn-edge); background: var(--verdict-warn-bg); }
  .row--bad { border-inline-start-color: var(--danger-edge); background: var(--verdict-danger-bg); }
  .row--ref { border-inline-start-color: var(--control-edge); }
  .row__head { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-2xs); }
  .row__name { font-weight: var(--weight-bold); color: var(--ink); overflow-wrap: anywhere; }
  .row__meta { font-size: var(--step--1); color: var(--ink-soft); overflow-wrap: anywhere; }
  .row__tag { margin-inline-start: auto; font-size: var(--step--1); font-weight: var(--weight-bold); color: var(--ink-soft); }
  .tag--ok { color: var(--ok-text); }
  .tag--warn { color: var(--warn-text); }
  .tag--bad { color: var(--danger-text); }
  .row__why, .row__note { font-size: var(--step--1); color: var(--ink); overflow-wrap: anywhere; }
  .ack { display: flex; gap: var(--space-2xs); align-items: center; min-block-size: 2.75rem; font-size: var(--step--1); cursor: pointer; }
  .ack input { inline-size: 1.25rem; block-size: 1.25rem; flex: none; }

  /* Reasoning gaps: a dashed edge and no verdict colour, so they never read as a policy result. */
  .reasoning { padding: var(--space-2xs) var(--space-sm); border: 1px dashed var(--control-edge); border-radius: var(--radius); }
  .reasoning ul { margin: 0; padding-inline-start: 1.2em; }

  .plan summary { cursor: pointer; font-weight: var(--weight-bold); color: var(--ink); min-block-size: 2.75rem; display: flex; align-items: center; }
  .plan pre { white-space: pre-wrap; overflow-wrap: anywhere; background: var(--surface-2); border: 1px solid var(--edge); border-radius: var(--radius); padding: var(--space-2xs) var(--space-sm); }
  .again {
    align-self: flex-start; padding: 0.55rem var(--space-md); border-radius: var(--radius); border: 1px solid var(--structure);
    background: transparent; color: var(--ink); cursor: pointer; font-weight: var(--weight-bold); min-block-size: 2.75rem;
  }
</style>
