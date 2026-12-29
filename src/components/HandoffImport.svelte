<script lang="ts">
  /**
   * HandoffImport — reads an `aiw.handoff/1.x` brief from the AI Research
   * Workbench, from a file or a link, shows what WeCan found, and hands Build Studio only what
   * carryPlan() allows (contract DECISIONS.md D3, D7 and D10).
   *
   * Privacy and safety (contract DECISIONS.md D7):
   *   - the file is read in the browser with File.text(), and a link by
   *     link.ts (D11). The contents are never sent anywhere. The only requests are the two static files Build Studio
   *     already loads, /catalog.json and /policy.json. Nothing reaches /api/*.
   *   - every piece of brief text is rendered with {...} text interpolation,
   *     never {@html}, and brief addresses are shown as a domain, never linked
   *     or fetched.
   *   - policy gates and reasoning gaps are drawn as separate sections with
   *     different edges, so a reasoning gap never reads as a policy result.
   *
   * Build Studio shows this only when PUBLIC_HANDOFF_IMPORT=on (BuildPage.astro).
   */
  import { tick, untrack } from 'svelte';
  import Receipt from './Receipt.svelte';
  import { parseHandoff, HANDOFF_LIMITS, type Handoff } from '../lib/handoff/schema.ts';
  import { readPlanLink, type LinkProblem } from '../lib/handoff/link.ts';
  import { reconcile, type CatalogItem, type ReconciliationReport, type PieceRow, STATUS_ORDER } from '../lib/handoff/reconcile.ts';
  import { carries, carryPlan, type CarriedPlan } from '../lib/handoff/carry.ts';
  import { uniqueNames } from '../lib/studio-stack.ts';
  import { IMPORT_STR, type Outcome } from './studio/import-strings.ts';
  import type { Lang } from './studio/strings.ts';
  import type { ExcludedOrg, ProviderSignals } from '../../enforcement/types.ts';

  /** onedit: the plan on screen changed, so any question about the old one is void. */
  /** linked: a plan that arrived in a link. It is read without a click; nothing carries until the builder says so. */
  let { lang, linked, oncarry, onedit, onback }: { lang: Lang; linked: { data: string } | null; oncarry: (plan: CarriedPlan) => void; onedit: () => void; onback: () => void } = $props();
  const t = $derived(IMPORT_STR[lang]);
  const num = (n: number) => n.toLocaleString(lang);

  let report = $state<ReconciliationReport | null>(null);
  let handoff = $state<Handoff | null>(null);
  let unknownFields = $state<string[]>([]);
  let errors = $state<string[]>([]);
  let tooBig = $state(false);
  let linkProblem = $state<LinkProblem | null>(null);
  let fromLink = $state(false);
  let busy = $state(false);
  // Counts what was opened, so a slow read never replaces a newer one.
  let turn = 0;
  let foundHead = $state<HTMLElement | null>(null);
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

  function clear() {
    onedit();
    turn += 1;
    errors = []; tooBig = false; linkProblem = null; fromLink = false; busy = false;
    report = null; handoff = null; unknownFields = []; acknowledged = new Set();
  }

  async function onFile(e: Event) {
    clear();
    const file = (e.currentTarget as HTMLInputElement).files?.[0];
    if (!file) return;
    if (file.size > HANDOFF_LIMITS.maxBytes) { tooBig = true; return; }
    await open(async () => ({ ok: true, text: await file.text() }));
  }

  async function onLink(data: string) {
    clear();
    fromLink = true;
    await open(() => readPlanLink(data));
  }
  $effect(() => { const l = linked; if (l) untrack(() => { void onLink(l.data); }); });

  /** Reads a plan and checks it. The text is untrusted, whichever way it came. */
  async function open(read: () => ReturnType<typeof readPlanLink>) {
    const mine = turn;
    busy = true;
    try {
      const got = await read();
      if (mine !== turn) return; // a newer plan, or none, is on screen now
      if (!got.ok) { linkProblem = got.problem; return; }
      const parsed = parseHandoff(got.text);
      if (!parsed.ok) { errors = parsed.errors; return; }
      await loadSources();
      if (mine !== turn) return;
      handoff = parsed.handoff;
      unknownFields = parsed.unknownFields;
      run();
      await tick();
      foundHead?.focus();
    } finally {
      if (mine === turn) busy = false;
    }
  }

  function toggleAck(id: string, on: boolean) {
    onedit();
    const next = new Set(acknowledged);
    if (on) next.add(id); else next.delete(id);
    acknowledged = next;
    run();
  }

  async function reset() {
    clear();
    await tick(); // the file picker mounts again once the report is cleared
    if (input) { input.value = ''; input.focus(); }
  }

  function outcomeOf(p: PieceRow, r: ReconciliationReport): Outcome {
    if (p.status === 'blocked') return 'blocked';
    if (carries(p, r)) return 'carries';
    if (!r.policy.loaded || !r.catalog.loaded) return 'unchecked';
    if (p.status === 'rule_conflict') return 'rule';
    return p.needsAck ? 'needs_ok' : 'review';
  }
  const MARK: Record<Outcome, string> = { carries: '✓', needs_ok: '!', review: '!', rule: '!', unchecked: '!', blocked: '✕' };
  const tone = (o: Outcome) => (o === 'blocked' ? 'bad' : o === 'carries' ? 'ok' : 'warn');
  const internal = (href: string) => (/^\/[a-z0-9/_-]*\/?$/i.test(href) ? href : null);
  const gates = $derived(report ? report.pieces.filter((p) => p.status !== 'reference_only').sort((a, b) => STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status)) : []);
  const refs = $derived(report ? report.pieces.filter((p) => p.status === 'reference_only') : []);
  const carrying = $derived(report ? gates.filter((p) => carries(p, report!)).length : 0);
  const checked = $derived(!!report && report.policy.loaded && report.catalog.loaded);
  const noteOf = (id: string) => handoff?.pieces.find((p) => p.source_id === id)?.notes;
  const ruleWords = $derived(handoff ? (Object.keys(t.rules) as (keyof typeof t.rules)[]).filter((k) => handoff!.rules[k]).map((k) => t.rules[k]) : []);
</script>

<section class="handoff" aria-labelledby="handoff-head">
  <h2 id="handoff-head" class:visually-hidden={!!report} tabindex="-1">{t.head}</h2>
  {#if !report}
    <p>{t.intro}</p>
    <label class="pick">
      <span>{t.pick}</span>
      <input bind:this={input} type="file" accept="application/json,.json" onchange={onFile} disabled={busy} />
    </label>
  {/if}

  <div class="result" aria-live="polite">
    {#if busy}
      <Receipt status="pending" title={t.reading} />
    {/if}
    {#if tooBig}
      <Receipt status="warn" title={t.refused} action={t.tooBig} />
    {:else if linkProblem === 'unsupported'}
      <Receipt status="warn" title={t.linkRefused} action={t.linkOldBrowser} />
    {:else if linkProblem}
      <Receipt status="warn" title={t.linkRefused} action={t.linkHelp} />
    {:else if errors.length}
      <Receipt status="warn" title={fromLink ? t.linkRefused : t.refused} action={fromLink ? t.linkHelp : t.refusedHelp} />
      <p class="meta">{t.details} <span lang="en" dir="ltr">{errors.join(' ')}</span></p>
    {/if}
  </div>

  {#if report && handoff}
    {@const [st, title, action] = t.labels[report.label]}
    <h2 bind:this={foundHead} tabindex="-1">{t.found}</h2>
    <p class="meta">{t.from(handoff.project.name, (handoff.provenance?.exported_at ?? handoff.created_at).slice(0, 10))}</p>
    {#if fromLink}<p class="from-link">{t.fromLink}</p>{/if}
    <div class="result" role="status">
      <Receipt status={st} {title} {action} />
      <p>{checked ? t.tally(carrying, gates.length - carrying) : t.wordsOnly}</p>
    </div>

    <section aria-labelledby="handoff-gates">
      <h3 id="handoff-gates">{t.gatesHead}</h3>
      <p class="meta">{t.gatesIntro}</p>
      {#if gates.length === 0}<p>{t.noGates}</p>{/if}
      <ul class="rows" role="list">
        {#each gates as p, i (`${p.source_id}-${i}`)}
          {@const o = outcomeOf(p, report)}
          <li class="row row--{tone(o)}" data-outcome={o}>
            <span class="row__head">
              <span class="row__name">{p.title}</span>
              <span class="row__tag tag--{tone(o)}"><span aria-hidden="true">{MARK[o]}</span> {t.outcome[o]}</span>
            </span>
            <span class="row__meta">{t.status[p.status]} · {t.roles[p.role]} · {p.domain}</span>
            <span class="row__why">{t.why[p.status]}</span>
            {#if p.blocked?.by === 'catalog'}<span class="row__why">{t.blockedCatalog(p.blocked.detail)}</span>{/if}
            {#if p.blocked?.by === 'owner'}<span class="row__why">{t.blockedOwner(p.blocked.owner)}</span>{/if}
            {#if p.blocked?.by === 'needs'}<span class="row__why">{t.blockedNeeds(p.blocked.needs)}</span>{/if}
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

    <details class="more">
      <summary>{t.moreHead}</summary>
      <div class="more__body">
      <div class="project">
        <dl>
          <dt>{t.goal}</dt><dd>{handoff.project.goal}</dd>
          {#if handoff.project.success_definition}<dt>{t.good}</dt><dd>{handoff.project.success_definition}</dd>{/if}
          {#if handoff.project.human_decision}<dt>{t.decides}</dt><dd>{handoff.project.human_decision}</dd>{/if}
          <dt>{t.rulesHead}</dt><dd>{ruleWords.length ? ruleWords.join(' · ') : t.noRules}</dd>
        </dl>
        <p class="meta">
          {handoff.provenance?.notes_included ? t.notesIn : t.notesOut}
          {#if handoff.provenance?.library_items != null} {t.libraryCount(num(handoff.provenance.library_items))}{/if}
        </p>
      </div>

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
        <p class="meta">{t.checkedAgainst(num(report.catalog.entries), report.policy.generated_at?.slice(0, 10) ?? null)}</p>
      </div>
    </details>
    <div><button type="button" class="btn btn--text again" onclick={reset}>{t.again}</button></div>
  {/if}

  <div class="nav">
    <button type="button" class="btn btn--text" onclick={onback}>{t.back}</button>
    {#if report && handoff}<button type="button" class="btn btn--primary" onclick={() => oncarry(carryPlan(handoff!, report!, uniqueNames(sources?.catalog ?? [])))}>{t.carryOn}</button>{/if}
  </div>
</section>

<style>
  .handoff { display: flex; flex-direction: column; gap: var(--space-sm); }
  .result { display: grid; gap: var(--space-2xs); }
  .result:empty { display: none; }
  .more__body { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--space-md); padding-block-end: var(--space-sm); }
  .visually-hidden { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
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

  .plan pre { white-space: pre-wrap; overflow-wrap: anywhere; background: var(--surface-2); border: 1px solid var(--edge); border-radius: var(--radius); padding: var(--space-2xs) var(--space-sm); }
</style>
