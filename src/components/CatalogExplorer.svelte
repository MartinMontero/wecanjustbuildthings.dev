<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { PAGE_SIZE, catalogMatches, compareItems, facetCounts, hasDescription, readView, writeView, type CatalogView, type FacetDim, type SortMode } from '../lib/catalog-filter.ts';
  import { NEEDS, isNeed, toolsForNeed, type NeedId } from '../lib/catalog-needs.ts';
  import { loadSession, updateSession, subscribeSession, toggleExtraTool, type BuildSession } from '../lib/build-session.ts';
  import { catalogBuildBase, catalogBuildHref } from '../lib/catalog-cta.ts';
  import { uniqueNames } from '../lib/studio-stack.ts';
  import { STRINGS, normalizeLang } from './catalog/strings.ts';
  import Receipt from './Receipt.svelte';

  interface Item {
    name: string;
    url: string;
    kind: string;
    ecosystem: string;
    category: string;
    protocols: string[];
    license: string;
    maintenance: string;
    verification: string;
    advisory: string | null;
    repo: string | null;
    uses: number;
    desc: string;
  }

  // `_hay` is a precomputed lowercase search string so live filtering doesn't
  // rebuild it for every item on every keystroke (~2k items × 6 reactive passes).
  type IndexedItem = Item & { _hay: string };

  let { lang: initialLang = 'en' }: { lang?: string } = $props();
  const lang = normalizeLang(initialLang);
  const t = STRINGS[lang];

  let items = $state<IndexedItem[]>([]);
  let loading = $state(true);
  let failed = $state(false);
  let limit = $state(PAGE_SIZE);
  let filtersOpen = $state(false); // open on computers, set once mounted

  // ---------- what the visitor is looking at (kept in the page address) ----------
  let need = $state<NeedId | null>(null);
  let q = $state('');
  let sort = $state<SortMode>('uses');
  let facets = $state.raw<CatalogView['facets']>(readView('').facets);
  let placed = $state(false); // true once the address has been read
  const view = $derived<CatalogView>({ need, text: q, sort, facets, shown: limit });

  function readAddress() {
    const v = readView(location.search);
    need = isNeed(v.need) ? v.need : null;
    q = v.text; sort = v.sort; facets = v.facets; limit = v.shown;
  }
  onMount(() => {
    readAddress();
    placed = true;
    for (const g of GROUPS) if (facets[g.dim].size) groupOpen[g.dim] = true;
    filtersOpen = matchMedia('(min-width: 50.01rem)').matches;
    window.addEventListener('popstate', readAddress);
    return () => window.removeEventListener('popstate', readAddress);
  });
  $effect(() => {
    const search = writeView(view);
    if (!placed) return;
    if (search !== location.search) history.replaceState(history.state, '', location.pathname + search + location.hash);
    // A tool's page reads this for its way back (PageTitle.astro).
    try { sessionStorage.setItem('wcb.catalog.view', search); } catch { /* storage off: the link still opens the Catalog */ }
  });

  const prefix = lang === 'en' ? '' : `/${lang}`; // stay in the visitor's language
  const home = `${prefix}/catalog/`;
  /** Needs are links, so they work before this script does. Choosing one again lets it go. */
  const needHref = (id: NeedId) => writeView({ ...view, need: need === id ? null : id, shown: PAGE_SIZE }) || home;
  function chooseNeed(e: MouseEvent, id: NeedId | null) {
    if (e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return; // open in a new tab, as asked
    e.preventDefault();
    const next = need === id ? null : id;
    history.pushState(null, '', location.pathname + writeView({ ...view, need: next, shown: PAGE_SIZE }));
    need = next;
    limit = PAGE_SIZE;
  }
  function toggleFacet(dim: FacetDim, value: string) {
    const set = new Set(facets[dim]);
    set.has(value) ? set.delete(value) : set.add(value);
    facets = { ...facets, [dim]: set };
    limit = PAGE_SIZE;
  }
  /** Clears the search and filters. The need stays: it has its own way out. */
  function clearAll() {
    q = ''; facets = readView('').facets; limit = PAGE_SIZE;
    void keepPlace();
  }
  /** When the button just pressed has gone, keyboard and screen-reader visitors
   *  continue from what replaced it, not from the top of the page. */
  let resultsTitle = $state<HTMLElement>();
  let retryButton = $state<HTMLElement>();
  async function keepPlace() {
    await tick();
    if (!document.activeElement || document.activeElement === document.body) (retryButton ?? resultsTitle)?.focus();
  }
  async function tryAgain() {
    await loadCatalog();
    await keepPlace();
  }

  // ---------- the shared build ----------
  // `inBuild` = tools already staged (the adjustments.extra channel BuildStudio
  // restores on mount); `buildSeed` = the tool the Studio will open at; `buildStatus`
  // feeds an aria-live region so every add/remove is announced. Synced on mount and
  // across tabs via subscribeSession.
  let inBuild = $state<Set<string>>(new Set());
  let buildSeed = $state<string | null>(null);
  let buildStatus = $state('');
  const syncBuild = (s: BuildSession) => {
    inBuild = new Set(s.adjustments.extra);
    buildSeed = s.seededTool;
  };
  onMount(() => { syncBuild(loadSession()); return subscribeSession(syncBuild); });
  const buildBase = catalogBuildBase(lang);
  const buildHref = $derived(catalogBuildHref(lang, buildSeed, inBuild));
  function toggleBuild(name: string) {
    const wasIn = inBuild.has(name);
    syncBuild(updateSession((s) => toggleExtraTool(s, name)));
    buildStatus = `${name} ${wasIn ? t.statusRemoved : t.statusAdded} — ${inBuild.size} ${t.trayLabel}`;
  }

  // ---------- the catalog ----------
  async function loadCatalog() {
    loading = true;
    failed = false;
    try {
      const res = await fetch('/catalog.json');
      if (!res.ok) throw new Error(String(res.status));
      const raw = (await res.json()) as Item[];
      const names = uniqueNames(raw); // two tools can share a name; the build keeps them apart
      items = raw.map((it) => ({ ...it, name: names.get(it.url) ?? it.name })).map((it) => ({
        ...it,
        _hay: `${it.name} ${it.desc} ${it.ecosystem} ${it.category} ${it.license} ${it.protocols.join(' ')}`.toLowerCase(),
      }));
      // The plain lists below the explorer are for visitors it cannot serve.
      document.documentElement.dataset.catalogLive = '';
    } catch {
      failed = true;
    } finally {
      loading = false;
    }
  }
  onMount(() => { void loadCatalog(); });

  const query = $derived({ text: q, facets });
  const base = $derived(need ? toolsForNeed(need, items) : items);
  const filtered = $derived.by(() => {
    const hits = base.filter((it) => catalogMatches(it, query));
    // A need comes in its own order, best first, unless A–Z is asked for.
    return need && sort === 'uses' ? hits : hits.sort((a, b) => compareItems(sort, a, b));
  });
  const GROUPS = $derived<{ dim: FacetDim; title: string; get: (it: IndexedItem) => string[]; label?: Record<string, string> }[]>([
    { dim: 'verification', title: t.facetVerification, get: (it) => [it.verification], label: t.verification },
    { dim: 'kind', title: t.facetType, get: (it) => [it.kind], label: t.kinds },
    { dim: 'ecosystem', title: t.facetEcosystem, get: (it) => [it.ecosystem] },
    { dim: 'protocol', title: t.facetNetwork, get: (it) => it.protocols },
    { dim: 'category', title: t.facetCategory, get: (it) => [it.category] },
  ]);
  // Each group stays as the visitor leaves it.
  let groupOpen = $state<Record<FacetDim, boolean>>({ verification: true, kind: true, ecosystem: false, protocol: false, category: false });
  const filterCount = $derived(Object.values(facets).reduce((n, s) => n + s.size, 0));
</script>

<div class="explorer">
  <div class="live">
    <label class="search">
      <span class="sr-only">{t.searchLabel}</span>
      <input type="search" placeholder={t.search(base.length)} bind:value={q} oninput={() => (limit = PAGE_SIZE)} />
    </label>

    <nav class="needs" aria-labelledby="needs-title">
      <h2 id="needs-title">{t.needsTitle}</h2>
      <ul>
        {#each NEEDS as id (id)}
          <li><a class="need" href={needHref(id)} aria-current={need === id ? 'true' : undefined} onclick={(e) => chooseNeed(e, id)}>{t.needs[id]}</a></li>
        {/each}
      </ul>
      <p class="unsure">{t.unsure} <a href={buildBase}>{t.unsureLink}</a></p>
    </nav>

    {#if loading}
      <!-- Designed loading state: a skeleton of the card grid, so the layout (and
           the LCP element) is stable before /catalog.json arrives. -->
      <div class="skeleton-wrap" aria-hidden="true">
        <div class="cards cards--skeleton">
          {#each Array(6) as _}
            <div class="card card--skeleton">
              <div class="sk-line sk-line--title"></div>
              <div class="sk-line"></div>
              <div class="sk-line sk-line--short"></div>
            </div>
          {/each}
        </div>
      </div>
      <p class="sr-only" role="status">{t.loading}</p>
    {:else if failed}
      <div class="state" role="alert">
        <Receipt status="danger" title={t.errorTitle} evidence={t.loadFailed}>
          <button type="button" class="state-btn" bind:this={retryButton} onclick={tryAgain}>{t.retry}</button>
        </Receipt>
      </div>
    {:else}
      <div class="results-head">
        <h2 tabindex="-1" bind:this={resultsTitle}>{need ? t.needs[need] : t.everything}</h2>
        <p class="results-count" role="status">{t.results(filtered.length)}</p>
        <label class="sort">
          {t.sort}
          <select bind:value={sort}>
            <option value="uses">{need ? t.sortNeed : t.sortUses}</option>
            <option value="name">{t.sortName}</option>
          </select>
        </label>
      </div>
      <div class="layout">
        <details class="filters" bind:open={filtersOpen}>
          <summary>{t.filters(filterCount)}</summary>
          {#each GROUPS as g (g.dim)}
            <details class="group" bind:open={groupOpen[g.dim]}>
              <summary>{g.title}</summary>
              <div class="opts">
                {#each facetCounts(base, query, g.dim, g.get) as [value, count] (value)}
                  <label class="opt" class:on={facets[g.dim].has(value)}>
                    <input type="checkbox" checked={facets[g.dim].has(value)} onchange={() => toggleFacet(g.dim, value)} />
                    <span class="opt-label">{g.label?.[value] ?? value}</span>
                    <span class="opt-count">{count}</span>
                  </label>
                {/each}
              </div>
            </details>
          {/each}
          {#if filterCount}<button type="button" class="link" onclick={clearAll}>{t.clearAll}</button>{/if}
        </details>

        <div class="results">
          {#if filtered.length === 0}
            <div class="state">
              <Receipt status="pending" title={t.emptyTitle} evidence={t.emptyHint}>
                {#if need}<button type="button" class="state-btn search-all" onclick={(e) => { chooseNeed(e, null); void keepPlace(); }}>{t.searchAll}</button>{/if}
                <button type="button" class="state-btn" onclick={clearAll}>{t.clearAll}</button>
              </Receipt>
            </div>
          {/if}
          <ul class="cards">
            {#each filtered.slice(0, limit) as it (it.url)}
              <li class="card card--{it.verification}">
                <div class="card-top">
                  <a class="card-name" href={prefix + it.url}><bdi>{it.name}</bdi></a>
                  <span class="badges">
                    <span class="wcb-badge wcb-badge--{it.verification}">{t.verification[it.verification] ?? it.verification}</span>
                    {#if it.maintenance !== 'unknown'}<span class="wcb-badge wcb-badge--{it.maintenance}">{t.maintenance[it.maintenance] ?? it.maintenance}</span>{/if}
                    {#if it.advisory}<span class="wcb-badge wcb-badge--advisory">{t.origin(it.advisory)}</span>{/if}
                  </span>
                </div>
                {#if hasDescription(it)}
                  <p class="card-desc" lang="en" dir="ltr">{it.desc}</p>
                {:else}
                  <p class="card-desc card-desc--none">{t.noDescription}</p>
                {/if}
                <div class="card-meta">
                  <span>{it.ecosystem}</span> · <span>{it.license}</span>
                  {#if it.uses > 0}· <span>{t.usedIn(it.uses)}</span>{/if}
                </div>
                {#if it.lockdownRecipe}
                  <a class="card-build" href={buildBase.replace('/build/', it.lockdownRecipe)}>{t.openRecipe}</a>
                {:else if it.kind !== 'dataset'}
                  <button
                    type="button"
                    class="card-build"
                    class:on={inBuild.has(it.name)}
                    aria-pressed={inBuild.has(it.name)}
                    aria-label={`${inBuild.has(it.name) ? t.removeAria : t.addAria}: ${it.name}`}
                    onclick={() => toggleBuild(it.name)}
                  >{inBuild.has(it.name) ? t.inBuild : t.addToBuild}</button>
                {/if}
              </li>
            {/each}
          </ul>
          {#if filtered.length > limit}
            <button type="button" class="more" onclick={() => (limit += PAGE_SIZE)}>{t.showMore(filtered.length - limit)}</button>
          {/if}
          {#if need && filtered.length}
            <p class="need-note">{t.needNote}</p>
            <button type="button" class="state-btn search-all" onclick={(e) => { chooseNeed(e, null); void keepPlace(); }}>{t.searchAll}</button>
          {/if}
        </div>
      </div>
    {/if}

    <!-- Always-present live region: announces every add/remove to screen readers. -->
    <p class="sr-only" role="status" aria-live="polite">{buildStatus}</p>

    <!-- Persistent, sticky "build tray": keeps the builder oriented (what's staged) and
         in control (when to move on), with a guided next step into Build. -->
    {#if inBuild.size}
      <div class="build-tray">
        <span class="build-tray__count"><strong>{inBuild.size}</strong> {t.trayLabel}</span>
        <span class="build-tray__hint">{t.trayHint}</span>
        <a class="build-tray__cta" href={buildHref}>{t.trayCta}</a>
      </div>
    {/if}
  </div>

  <details class="labels">
    <summary>{t.labelsTitle}</summary>
    <ul class="cat-legend">
      <li><span class="wcb-badge wcb-badge--verified">{t.verification.verified}</span> {t.legendVerifiedText}</li>
      <li><span class="wcb-badge wcb-badge--under_review">{t.verification.under_review}</span> {t.legendUnderReviewText}</li>
      <li><span class="wcb-badge wcb-badge--active">{t.legendActive}</span> {t.legendActiveText}</li>
      <li><span class="wcb-badge wcb-badge--dormant">{t.maintenance.dormant}</span> {t.legendQuietText}</li>
      <li><span class="wcb-badge wcb-badge--advisory">{t.legendOrigin}</span> {t.legendOriginText}</li>
    </ul>
  </details>
</div>

<style>
  .explorer { margin: var(--space-sm) 0 var(--space-md); }
  /* Without scripts nothing in here can work; the plain lists below take over. */
  @media (scripting: none) { .live { display: none; } }
  :global(html[data-catalog-live] .catalog-static) { display: none; }
  h2 { font-size: var(--step-1); margin: 0; }
  .search { display: block; }
  .needs { margin-block: var(--space-sm); }
  .needs ul { list-style: none; padding: 0; margin: var(--space-2xs) 0 0; display: grid; gap: var(--space-2xs); grid-template-columns: repeat(auto-fill, minmax(min(100%, 10rem), 1fr)); }
  .need {
    display: flex; align-items: center; block-size: 100%; min-block-size: 2.75rem;
    padding: var(--space-3xs) var(--space-xs); border: 1px solid var(--control-edge); border-radius: var(--radius);
    background: var(--surface); color: var(--ink); text-decoration: none; line-height: 1.3; font-size: var(--step--1); font-weight: var(--weight-bold);
  }
  .need:hover { border-color: var(--structure); }
  .need:focus-visible { outline: var(--focus-width) solid var(--ring); outline-offset: var(--focus-offset); }
  .need[aria-current] { border-color: var(--structure); background: var(--structure); color: var(--bg); }
  .need[aria-current]::before { content: "✓"; margin-inline-end: 0.4em; }
  .unsure { margin: var(--space-xs) 0 0; font-size: var(--step--1); color: var(--ink-soft); }
  .results-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--space-3xs) var(--space-sm); margin-bottom: var(--space-xs); }
  .results-count { margin: 0; color: var(--ink-soft); font-size: var(--step--1); flex: 1; }
  .need-note, .card-desc--none { color: var(--ink-soft); font-size: var(--step--1); }
  summary { cursor: pointer; font-weight: var(--weight-bold); min-block-size: 2.75rem; display: flex; align-items: center; }
  summary:focus-visible { outline: var(--focus-width) solid var(--ring); outline-offset: var(--focus-offset); }
  /* The site's text styles space and indent lists and folds; these are controls. */
  .explorer li { margin: 0; }
  .explorer details { border-inline-start: 0; padding-inline-start: 0; margin-block: 0; }
  .explorer .opts { margin-block: 0 var(--space-2xs); }
  .explorer .opt { margin: 0; }
  .explorer .group { border-top: 1px solid var(--edge); }
  .group > summary { font-size: var(--step--1); color: var(--ink-soft); }
  .explorer .labels { margin-top: var(--space-md); border-top: 1px solid var(--edge); }
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  .cat-legend { list-style: none; margin: 0; padding: 0; display: flex; flex-wrap: wrap; gap: var(--space-3xs) var(--space-sm); font-size: var(--step--1); color: var(--ink-soft); }
  .cat-legend li { display: flex; align-items: center; gap: 0.4rem; }
  .search input {
    width: 100%; padding: 0.55rem 0.75rem; font-size: max(16px, 1rem);
    border: 1px solid var(--control-edge); border-radius: var(--radius);
    background: var(--surface); color: var(--ink);
  }
  .sort { display: flex; gap: var(--space-3xs); align-items: center; color: var(--ink); font-size: var(--step--1); }
  .sort select { padding: var(--space-3xs); font-size: max(16px, 1rem); border-radius: var(--radius); border: 1px solid var(--control-edge); background: var(--surface); color: var(--ink); }
  .layout { display: grid; grid-template-columns: 15rem minmax(0, 1fr); gap: 1.5rem; align-items: start; }
  @media (max-width: 50rem) { .layout { grid-template-columns: 1fr; } }
  .opts { display: flex; flex-direction: column; gap: var(--space-3xs); margin-top: var(--space-3xs); max-height: 14rem; overflow-y: auto; }
  .opt {
    display: flex; align-items: center; gap: 0.45rem; font-size: 0.85rem;
    padding: 0.2rem 0.3rem; border-radius: var(--radius-sm); cursor: pointer;
    color: var(--ink); border: 1px solid transparent;
  }
  .opt input { accent-color: var(--structure); }
  .opt:hover { background: var(--surface-2); }
  .opt.on { background: var(--surface-2); border-color: var(--structure); }
  .opt-label { flex: 1; }
  .opt-count {
    color: var(--ink-soft); font-variant-numeric: tabular-nums;
    background: var(--surface-2); border-radius: var(--radius-pill);
    padding: 0.05em 0.5em; font-size: var(--step--1);
  }
  .opt.on .opt-count { background: var(--surface); }
  .link { background: none; border: 0; color: var(--structure); cursor: pointer; font: inherit; padding: 0; text-decoration: underline; }
  .state { max-width: 34rem; margin: var(--space-md) auto; }
  .state-btn {
    margin-top: var(--space-2xs); font: inherit; font-weight: var(--weight-bold);
    padding: var(--space-3xs) var(--space-sm); min-block-size: 2.75rem;
    border-radius: var(--radius-sm); cursor: pointer;
    border: 1px solid var(--control-edge); background: var(--surface-2); color: var(--ink);
  }
  .state-btn:focus-visible { outline: var(--focus-width) solid var(--ring); outline-offset: var(--focus-offset); }
  /* Receipt-card grid: 1 → 2 → 3 columns as space allows (D3). Each card is a
     mini receipt: stamped status edge + verdict wash keyed by verification, so
     trust is readable at grid density (icon+word+colour via .wcb-badge). */
  .cards {
    list-style: none; padding: 0; margin: 0; display: grid; gap: var(--space-xs);
    grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr));
  }
  .card {
    border: 1px solid var(--edge); border-inline-start-width: 4px;
    border-radius: var(--radius); padding: var(--space-xs) var(--space-sm);
    background: var(--surface);
    display: flex; flex-direction: column;
  }
  .card--verified { border-inline-start-color: var(--ok-edge); background: var(--verdict-ok-bg); }
  .card--under_review { border-inline-start-color: var(--warn-edge); background: var(--verdict-warn-bg); }
  .card--blocked { border-inline-start-color: var(--danger-edge); background: var(--verdict-danger-bg); }
  .card-top { display: flex; justify-content: space-between; gap: 0.75rem; flex-wrap: wrap; align-items: baseline; }
  .card-name { font-weight: 700; font-size: 1.02rem; overflow-wrap: anywhere; }
  .card-desc { margin: var(--space-3xs) 0; color: var(--ink); font-size: var(--step-0); flex: 1; }
  .card-meta { color: var(--ink-soft); font-size: var(--step--1); }
  .card-build {
    margin-top: 0.6rem; font: inherit; font-size: 0.82rem; cursor: pointer;
    padding: 0.25rem 0.6rem; border-radius: 0.4rem; align-self: flex-start;
    border: 1px solid var(--control-edge); background: var(--surface-2); color: var(--ink);
  }
  .card-build:hover { border-color: var(--structure); }
  .card-build.on { border-color: var(--structure); color: var(--structure); font-weight: var(--weight-bold); }
  .card-build:focus-visible { outline: var(--focus-width) solid var(--ring); outline-offset: var(--focus-offset); }

  /* Sticky "build tray" — stays in view as the builder scrolls, so they always know
     what's staged and have a one-click, oriented way into the Build Studio. */
  .build-tray {
    position: sticky; bottom: 0.6rem; z-index: 5;
    display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem 0.9rem;
    margin-top: 1rem; padding: 0.7rem 1rem;
    background: var(--bg); color: var(--ink);
    border: 1px solid var(--structure); border-radius: var(--radius);
    box-shadow: var(--shadow-1); /* the one sanctioned shadow (tokens.css) */
  }
  /* Phones: clear of the site menu's bottom bar. */
  @media (max-width: 37.49em) {
    .build-tray { bottom: calc(var(--bar-size) + 0.6rem); }
  }
  .build-tray__count { font-size: 0.92rem; }
  .build-tray__count strong { color: var(--structure); }
  .build-tray__hint { flex: 1 1 16rem; font-size: var(--step--1); color: var(--ink-soft); }
  .build-tray__cta {
    font-weight: 700; white-space: nowrap; text-decoration: none;
    color: var(--structure);
    padding: var(--space-3xs) var(--space-xs); border-radius: var(--radius); border: 1px solid var(--structure);
  }
  .build-tray__cta:hover { background: color-mix(in srgb, var(--structure) 14%, transparent); }
  .build-tray__cta:focus-visible { outline: var(--focus-width) solid var(--ring); outline-offset: var(--focus-offset); }
  .badges { display: flex; gap: 0.3rem; flex-wrap: wrap; }
  /* Skeleton loading grid — same geometry as the receipt-card grid so the LCP
     element doesn't shift when /catalog.json lands. */
  .cards--skeleton { display: grid; gap: var(--space-xs); grid-template-columns: repeat(auto-fill, minmax(min(100%, 16rem), 1fr)); }
  .card--skeleton { border: 1px solid var(--edge); border-radius: var(--radius); padding: var(--space-sm); background: var(--surface); }
  .sk-line { block-size: 0.8em; border-radius: var(--radius-sm); background: var(--surface-2); margin-block: var(--space-3xs); animation: sk-pulse 1.4s var(--ease-in-out) infinite; }
  .sk-line--title { block-size: 1.1em; inline-size: 55%; }
  .sk-line--short { inline-size: 40%; }
  @keyframes sk-pulse { 50% { opacity: 0.5; } }
  @media (prefers-reduced-motion: reduce) { .sk-line { animation: none; } }
  .more { margin-top: var(--space-sm); padding: var(--space-2xs) var(--space-sm); border-radius: var(--radius); border: 1px solid var(--control-edge); background: var(--surface-2); color: var(--ink); cursor: pointer; }
  /* Touch targets. */
  .search input, .sort select, .more { min-block-size: 2.75rem; }
  .opt { min-block-size: 1.75rem; }
</style>
