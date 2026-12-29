<script lang="ts">
  import { onMount, tick } from 'svelte';
  import type { ExcludedOrg, Ecosystem } from '../../enforcement/types.ts';
  import { verdict, worstFirst, type CheckIndex, type Verdict } from '../lib/check-verdict.ts';
  import { parseDependencyInput, dependencyInputError } from '../lib/policy-input.ts';
  import Receipt from './Receipt.svelte';

  /**
   * PolicyChecker — the thesis surface (DESIGN §5). The verdict is a Receipt:
   * CLEAN (stamped ok, only when everything was checked) / NOT FULLY CHECKED /
   * BLOCKED (customs stamp + the chain that leads there), per-row receipts, and the CLI detail behind a "for developers"
   * disclosure. Fully localized (en/es/ar) via the house pattern: `lang` prop,
   * inline Record<Lang,…> string table, document.documentElement.lang fallback.
   */
  type Lang = 'en' | 'es' | 'ar';
  interface Props {
    lang?: string;
  }
  let { lang: langProp }: Props = $props();

  const STR: Record<
    Lang,
    {
      fieldLabel: string;
      ecosystemLabel: string;
      lookupLabel: string;
      checkButton: string;
      loadingButton: string;
      policyFailTitle: string;
      policyFailAction: string;
      emptyTitle: string;
      emptyAction: string;
      parseTitle: string;
      parseDetail: string;
      cleanTitle: string;
      cleanAction: (n: number) => string;
      blockedTitle: string;
      blockedAction: (blocked: number, total: number) => string;
      cleanWord: string;
      blockedWord: string;
      requiresWord: string;
      uncheckedWord: string;
      uncheckedTitle: string;
      uncheckedAction: (unchecked: number, total: number) => string;
      requires: (via: string, org: string) => string;
      checkedAt: (version: string) => string;
      uncheckedVersion: (version: string | undefined) => string;
      uncheckedVersionNeeds: (version: string, via: string, org: string) => string;
      uncheckedOld: string;
      uncheckedDirect: string;
      uncheckedNone: string;
      indexFailed: string;
      licensePending: string;
      ownedBy: (org: string) => string;
      devSummary: string;
      options: string;
      resultLabel: string;
      madeBy: (org: string) => string;
      another: string;
      requiresLocked: (via: string, org: string) => string;
      openRecipe: string;
      devNote: string;
    }
  > = {
    en: {
      fieldLabel: 'Paste a package.json, or one dependency per line (name or name ecosystem)',
      ecosystemLabel: 'Default ecosystem',
      lookupLabel: 'look up licenses',
      checkButton: 'Check against the policy',
      loadingButton: 'Loading policy…',
      policyFailTitle: 'The policy list could not be loaded',
      policyFailAction:
        'The check runs entirely on your device, but it needs the policy list first. Reload the page to try again.',
      emptyTitle: 'Nothing to check yet',
      emptyAction: 'Paste a package.json, or one dependency per line, then run the check.',
      parseTitle: 'That paste could not be read',
      parseDetail: "That looks like a package.json but couldn't be parsed as JSON. Paste a valid package.json, or list one dependency per line.",
      cleanTitle: 'Clean',
      cleanAction: (n) =>
        `${n === 1 ? 'It is' : `All ${n} are`} clean. We checked everything ${n === 1 ? 'it needs' : 'they need'}, and nothing is blocked.`,
      blockedTitle: 'Blocked',
      blockedAction: (blocked, total) =>
        `${blocked} of ${total} ${blocked === 1 ? 'belongs to, or needs code from,' : 'belong to, or need code from,'} a company this project blocks. Each one says why below.`,
      cleanWord: 'clean',
      blockedWord: 'blocked',
      requiresWord: 'needs blocked code',
      uncheckedWord: 'not fully checked',
      uncheckedTitle: 'Nothing blocked found, but not fully checked',
      uncheckedAction: (unchecked, total) =>
        `We could not check everything that ${unchecked} of ${total} ${unchecked === 1 ? 'needs' : 'need'}. Look at ${unchecked === 1 ? 'it' : 'them'} yourself before you rely on ${unchecked === 1 ? 'it' : 'them'}.`,
      requires: (via, org) => `needs ${via}, which is blocked with ${org}`,
      checkedAt: (v) => `version checked: ${v}`,
      uncheckedVersion: (v) => (v ? `We checked version ${v}, not the one you asked for. We found nothing blocked in it, but another version can need other packages.` : 'You asked for one version, and we do not know which one we checked.'),
      uncheckedVersionNeeds: (v, via, org) => `We checked version ${v}, not the one you asked for. That one needs ${via}, which is blocked with ${org}, so look at yours before you use it.`,
      uncheckedOld: 'Nothing blocked when we last checked, but that was more than 90 days ago.',
      uncheckedDirect: 'Nothing blocked in the packages it names itself. We have not checked what those packages need.',
      uncheckedNone: 'Its name is not on the blocklist. We have not checked what it needs.',
      indexFailed: 'The list of what each package needs could not be loaded, so only names were checked. Reload the page to try again.',
      licensePending: '…',
      ownedBy: (org) => `owned by ${org}`,
      devSummary: 'Check a whole project from the command line',
      options: 'Options',
      resultLabel: 'Result',
      madeBy: (org) => `First made by ${org}. The policy allows it as an open library, and marks it so you know.`,
      another: 'Find another in the Catalog',
      requiresLocked: (via, org) => `needs ${via}, from ${org}. Use it only with its lockdown recipe, which we tested on this version.`,
      openRecipe: 'Open its lockdown recipe',
      devNote:
        'This screens direct names by ownership; the full engine also walks the transitive tree and scans source — run it on a real project with:',
    },
    es: {
      fieldLabel: 'Pega un package.json, o una dependencia por línea (nombre o nombre ecosistema)',
      ecosystemLabel: 'Ecosistema por defecto',
      lookupLabel: 'buscar licencias',
      checkButton: 'Comprobar contra la política',
      loadingButton: 'Cargando la política…',
      policyFailTitle: 'No se pudo cargar la lista de la política',
      policyFailAction:
        'La comprobación se ejecuta por completo en tu dispositivo, pero primero necesita la lista de la política. Recarga la página para intentarlo de nuevo.',
      emptyTitle: 'Aún no hay nada que comprobar',
      emptyAction: 'Pega un package.json, o una dependencia por línea, y luego ejecuta la comprobación.',
      parseTitle: 'No se pudo leer lo pegado',
      parseDetail: 'Parece un package.json pero no se pudo analizar como JSON. Pega un package.json válido, o lista una dependencia por línea.',
      cleanTitle: 'Limpio',
      cleanAction: (n) =>
        `${n === 1 ? 'Está limpia' : `Las ${n} están limpias`}. Revisamos todo lo que ${n === 1 ? 'necesita' : 'necesitan'} y no hay nada bloqueado.`,
      blockedTitle: 'Bloqueado',
      blockedAction: (blocked, total) =>
        `${blocked} de ${total} ${blocked === 1 ? 'es de una empresa que este proyecto bloquea, o necesita su código' : 'son de empresas que este proyecto bloquea, o necesitan su código'}. Abajo se explica el motivo de cada una.`,
      cleanWord: 'limpia',
      blockedWord: 'bloqueada',
      requiresWord: 'necesita código bloqueado',
      uncheckedWord: 'sin revisar del todo',
      uncheckedTitle: 'No encontramos nada bloqueado, pero falta revisar',
      uncheckedAction: (unchecked, total) =>
        `No pudimos revisar todo lo que ${unchecked === 1 ? 'necesita' : 'necesitan'} ${unchecked} de ${total}. ${unchecked === 1 ? 'Revísala' : 'Revísalas'} por tu cuenta antes de confiar en ${unchecked === 1 ? 'ella' : 'ellas'}.`,
      requires: (via, org) => `necesita ${via}, bloqueado junto con ${org}`,
      checkedAt: (v) => `versión revisada: ${v}`,
      uncheckedVersion: (v) => (v ? `Revisamos la versión ${v}, no la que pediste. No encontramos nada bloqueado en ella, pero otra versión puede necesitar otros paquetes.` : 'Pediste una versión concreta y no sabemos cuál revisamos.'),
      uncheckedVersionNeeds: (v, via, org) => `Revisamos la versión ${v}, no la que pediste. Esa necesita ${via}, bloqueado junto con ${org}, así que revisa la tuya antes de usarla.`,
      uncheckedOld: 'No había nada bloqueado en la última revisión, pero fue hace más de 90 días.',
      uncheckedDirect: 'No hay nada bloqueado en los paquetes que nombra. No hemos revisado lo que necesitan esos paquetes.',
      uncheckedNone: 'Su nombre no está en la lista de bloqueo. No hemos revisado lo que necesita.',
      indexFailed: 'No se pudo cargar la lista de lo que necesita cada paquete, así que solo se revisaron los nombres. Recarga la página para intentarlo de nuevo.',
      licensePending: '…',
      ownedBy: (org) => `propiedad de ${org}`,
      devSummary: 'Revisa un proyecto entero desde la línea de comandos',
      options: 'Opciones',
      resultLabel: 'Resultado',
      madeBy: (org) => `La creó ${org}. La política la permite por ser una biblioteca abierta, y la señala para que lo sepas.`,
      another: 'Busca otra en el Catálogo',
      requiresLocked: (via, org) => `necesita ${via}, de ${org}. Úsala solo con su receta de bloqueo, que probamos con esta versión.`,
      openRecipe: 'Abrir su receta de bloqueo (en inglés)',
      devNote:
        'Esto examina nombres directos por propiedad; el motor completo también recorre el árbol transitivo y analiza el código — ejecútalo en un proyecto real con:',
    },
    ar: {
      fieldLabel: 'الصق ملف package.json، أو اعتمادًا واحدًا في كل سطر (الاسم أو الاسم ثم النظام البيئي)',
      ecosystemLabel: 'النظام البيئي الافتراضي',
      lookupLabel: 'ابحث عن الرخص',
      checkButton: 'تحقّق مقابل السياسة',
      loadingButton: 'جارٍ تحميل السياسة…',
      policyFailTitle: 'تعذّر تحميل قائمة السياسة',
      policyFailAction:
        'يعمل الفحص بالكامل على جهازك، لكنه يحتاج قائمة السياسة أولًا. أعد تحميل الصفحة للمحاولة مجددًا.',
      emptyTitle: 'لا شيء للفحص بعد',
      emptyAction: 'الصق ملف package.json، أو اعتمادًا واحدًا في كل سطر، ثم شغّل الفحص.',
      parseTitle: 'تعذّرت قراءة ما أُلصق',
      parseDetail: 'يبدو أنه ملف package.json لكن تعذّر تحليله كـ JSON. الصق ملف package.json صالحًا، أو اذكر اعتمادًا واحدًا في كل سطر.',
      cleanTitle: 'نظيف',
      cleanAction: (n) =>
        `جميع الاعتمادات نظيفة (${n}). فحصنا كل ما تحتاجه، ولا شيء منه محظور.`,
      blockedTitle: 'محظور',
      blockedAction: (blocked, total) =>
        `${blocked} من أصل ${total}: مملوكة لشركة يحظرها هذا المشروع أو تحتاج إلى شيفرتها. السبب مذكور لكل منها في الأسفل.`,
      cleanWord: 'نظيف',
      blockedWord: 'محظور',
      requiresWord: 'يحتاج شيفرة محظورة',
      uncheckedWord: 'لم يُفحص بالكامل',
      uncheckedTitle: 'لم نجد شيئًا محظورًا، لكن الفحص غير مكتمل',
      uncheckedAction: (unchecked, total) =>
        `لم نتمكن من فحص كل ما تحتاجه الاعتمادات التالية: ${unchecked} من أصل ${total}. افحصها بنفسك قبل الاعتماد عليها.`,
      requires: (via, org) => `يحتاج ${via}، وهو محظور مع ${org}`,
      checkedAt: (v) => `الإصدار الذي فُحص: ${v}`,
      uncheckedVersion: (v) => (v ? `فحصنا الإصدار ${v}، لا الإصدار الذي طلبته. لم نجد فيه شيئًا محظورًا، لكن إصدارًا آخر قد يحتاج إلى حزم أخرى.` : 'طلبت إصدارًا محددًا، ولا نعرف أي إصدار فحصنا.'),
      uncheckedVersionNeeds: (v, via, org) => `فحصنا الإصدار ${v}، لا الإصدار الذي طلبته. ذلك الإصدار يحتاج ${via}، وهو محظور مع ${org}، فافحص إصدارك قبل استخدامه.`,
      uncheckedOld: 'لم يكن هناك شيء محظور في آخر فحص، لكنه جرى قبل أكثر من 90 يومًا.',
      uncheckedDirect: 'لا شيء محظور في الحزم التي يذكرها مباشرة. لم نفحص ما تحتاجه تلك الحزم.',
      uncheckedNone: 'اسمه غير موجود في قائمة الحظر. لم نفحص ما يحتاجه.',
      indexFailed: 'تعذّر تحميل قائمة ما تحتاجه كل حزمة، لذلك فُحصت الأسماء فقط. أعد تحميل الصفحة للمحاولة مجددًا.',
      licensePending: '…',
      ownedBy: (org) => `مملوك لـ ${org}`,
      devSummary: 'افحص مشروعًا كاملًا من سطر الأوامر',
      options: 'خيارات',
      resultLabel: 'النتيجة',
      madeBy: (org) => `أنشأتها ${org} في الأصل. تسمح بها السياسة لأنها مكتبة مفتوحة، وتشير إلى ذلك لتكون على علم.`,
      another: 'ابحث عن بديل في الكتالوج',
      requiresLocked: (via, org) => `يحتاج ${via} من ${org}. لا تستخدمه إلا مع وصفة الحظر الخاصة به، وقد اختبرناها على هذا الإصدار.`,
      openRecipe: 'افتح وصفة الحظر الخاصة به (بالإنجليزية)',
      devNote:
        'يفحص هذا الأسماء المباشرة بحسب الملكية؛ ويتتبّع المحرّك الكامل أيضًا الشجرة الانتقالية ويفحص المصدر — شغّله على مشروع حقيقي مع:',
    },
  };

  const normalizeLang = (raw: string | undefined): Lang => {
    const v = (raw ?? '').toLowerCase().slice(0, 2);
    return v === 'es' || v === 'ar' ? v : 'en';
  };
  const lang = $derived(normalizeLang(langProp ?? (typeof document !== 'undefined' ? document.documentElement.lang : 'en')));
  const t = $derived(STR[lang]);

  let orgs = $state<ExcludedOrg[]>([]);
  let orgNames = $state<Record<string, string>>({});
  let policyReady = $state(false);
  let index = $state.raw<CheckIndex | null>(null);
  let policyFailed = $state(false);
  let input = $state('');
  let ecosystem = $state<Ecosystem>('js');
  let checked = $state(false);
  let parseError = $state('');
  let lookupLicenses = $state(true);

  interface Row {
    name: string;
    ecosystem: Ecosystem;
    verdict: Verdict;
    license?: string;
    licenseState?: 'pending' | 'done' | 'na';
  }
  let rows = $state<Row[]>([]);
  let result = $state<HTMLElement>();
  const catalogHref = $derived(lang === 'en' ? '/catalog/' : `/${lang}/catalog/`);

  onMount(async () => {
    try {
      const [res, saved] = await Promise.all([
        fetch('/policy.json'),
        // Without this file Check still catches blocked names, and says the rest was not checked.
        fetch('/check-index.json').then((x) => (x.ok ? x.json() : null)).catch(() => null),
      ]);
      const data = await res.json();
      index = saved;
      orgs = data.orgs;
      orgNames = Object.fromEntries(orgs.map((o) => [o.key, o.display_name.replace(/ \(.*\)$/, '')]));
      policyReady = true;
    } catch {
      policyFailed = true;
    }
  });

  async function fetchLicense(name: string, eco: Ecosystem): Promise<string | undefined> {
    try {
      const res = await fetch(`/api/license?eco=${encodeURIComponent(eco)}&name=${encodeURIComponent(name)}`);
      if (res.ok) {
        const data = await res.json();
        return data.license || undefined;
      }
    } catch { /* api unavailable (static preview) */ }
    return undefined;
  }

  /** Bring the answer to the reader, wherever the button was. */
  async function showResult() {
    await tick();
    result?.focus({ preventScroll: true });
    result?.scrollIntoView({ block: 'start' });
  }

  async function run() {
    if (!policyReady) return;
    // Malformed package.json → show a parse error, never a false "all clean".
    // dependencyInputError is the detector (its English sentence is the lib's
    // tested contract for other consumers); the island renders localized copy.
    parseError = dependencyInputError(input) ? t.parseDetail : '';
    if (parseError) { rows = []; checked = true; await showResult(); return; }
    const deps = parseDependencyInput(input, ecosystem);
    const found: Row[] = deps.map((d) => ({
      name: d.name,
      ecosystem: d.ecosystem,
      verdict: verdict(d, orgs, index),
      licenseState: lookupLicenses ? 'pending' : 'na',
    }));
    rows = worstFirst(found, (r) => r.verdict.kind);
    checked = true;
    await showResult();

    if (lookupLicenses) {
      // Best-effort, in parallel; degrades gracefully when /api is absent.
      await Promise.all(
        rows.map(async (r, i) => {
          const lic = await fetchLicense(r.name, r.ecosystem);
          rows[i] = { ...rows[i]!, license: lic, licenseState: 'done' };
        }),
      );
    }
  }

  const isBad = (v: Verdict) => v.kind === 'blocked' || v.kind === 'requires';
  const blockedCount = $derived(rows.filter((r) => isBad(r.verdict)).length);
  const uncheckedCount = $derived(rows.filter((r) => r.verdict.kind === 'unchecked').length);
  function why(v: Extract<Verdict, { kind: 'unchecked' }>): string {
    if (v.depth === 'version') return v.at && v.via && v.org ? t.uncheckedVersionNeeds(v.at, v.via, orgNames[v.org] ?? v.org) : t.uncheckedVersion(v.at);
    return { direct: t.uncheckedDirect, old: t.uncheckedOld, none: t.uncheckedNone }[v.depth];
  }
  const word = (v: Verdict) =>
    ({ blocked: t.blockedWord, requires: t.requiresWord, clean: t.cleanWord, unchecked: t.uncheckedWord })[v.kind];
</script>

<div class="checker">
  <label class="field">
    <span>{t.fieldLabel}</span>
    <textarea bind:value={input} rows="5" placeholder={'openai\nzod\n@atproto/api\ngithub.com/openai/openai-go go'}></textarea>
  </label>
  <button class="btn btn--primary run" onclick={run} disabled={!policyReady}>{policyReady ? t.checkButton : t.loadingButton}</button>
  <details class="options">
    <summary>{t.options}</summary>
    <div class="controls">
      <label>{t.ecosystemLabel}
        <select bind:value={ecosystem}>
          {#each ['js','rust','py','go','elixir','dart','ruby','kotlin','other'] as e}<option value={e}>{e}</option>{/each}
        </select>
      </label>
      <label class="cb"><input type="checkbox" bind:checked={lookupLicenses} /> {t.lookupLabel}</label>
    </div>
  </details>

  {#if policyFailed}
    <Receipt status="warn" title={t.policyFailTitle} action={t.policyFailAction} />
  {/if}

  <div class="result" role="region" aria-label={t.resultLabel} tabindex="-1" bind:this={result}>
    {#if checked && parseError}
      <Receipt status="warn" title={t.parseTitle} action={parseError} />
    {:else if checked && rows.length === 0}
      <Receipt status="pending" title={t.emptyTitle} action={t.emptyAction} />
    {:else if checked}
      {#if blockedCount > 0}
        <Receipt status="danger" title={t.blockedTitle} action={t.blockedAction(blockedCount, rows.length)} />
      {:else if uncheckedCount > 0}
        <Receipt status="warn" title={t.uncheckedTitle} action={t.uncheckedAction(uncheckedCount, rows.length)} />
      {:else}
        <Receipt status="ok" title={t.cleanTitle} action={t.cleanAction(rows.length)} />
      {/if}
      {#if !index}<p class="note">{t.indexFailed}</p>{/if}

      <ul class="rows">
        {#each rows as r}
          <li class="row" class:row--blocked={isBad(r.verdict)} class:row--unchecked={r.verdict.kind === 'unchecked'}>
            <span class="row__head">
              <span class="row__name">{r.name}</span>
              <span class="row__eco">{r.ecosystem}</span>
              {#if (r.verdict.kind === 'clean' || r.verdict.kind === 'requires' || (r.verdict.kind === 'unchecked' && r.verdict.depth !== 'version')) && r.verdict.at}<span class="row__eco">{t.checkedAt(r.verdict.at)}</span>{/if}
              <span class="row__tag" class:tag--bad={isBad(r.verdict)} class:tag--unsure={r.verdict.kind === 'unchecked'}>
                {word(r.verdict)}
              </span>
            </span>
            {#if r.verdict.kind === 'blocked'}
              <span class="row__chain">{r.name} → {t.ownedBy(orgNames[r.verdict.org] ?? r.verdict.org)}</span>
            {:else if r.verdict.kind === 'requires'}
              <span class="row__chain">{r.name} → {(r.verdict.recipe ? t.requiresLocked : t.requires)(r.verdict.via, orgNames[r.verdict.org] ?? r.verdict.org)}</span>
            {:else if r.verdict.kind === 'unchecked'}
              <span class="row__why">{why(r.verdict)}</span>
            {/if}
            {#if 'madeBy' in r.verdict && r.verdict.madeBy}
              <span class="row__why row__made">{t.madeBy(orgNames[r.verdict.madeBy] ?? r.verdict.madeBy)}</span>
            {/if}
            {#if r.verdict.kind === 'requires' && r.verdict.recipe}
              <a class="row__another" href={catalogHref.replace('/catalog/', r.verdict.recipe)}>{t.openRecipe}</a>
            {:else if isBad(r.verdict)}
              <a class="row__another" href={catalogHref}>{t.another}</a>
            {:else if r.licenseState === 'pending' || r.license}
              <span class="row__license">{r.licenseState === 'pending' ? t.licensePending : r.license}</span>
            {/if}
          </li>
        {/each}
      </ul>

      <details class="dev">
        <summary>{t.devSummary}</summary>
        <p>{t.devNote}</p>
        <pre><code>npx tsx enforcement/cli.ts all --tree .</code></pre>
      </details>
    {/if}
  </div>
</div>

<style>
  .checker { margin: var(--space-sm) 0 var(--space-lg); display: flex; flex-direction: column; gap: var(--space-sm); }
  .field { display: flex; flex-direction: column; gap: var(--space-2xs); }
  .field > span { font-weight: var(--weight-bold); font-size: var(--step--1); color: var(--ink); }
  textarea, select {
    padding: 0.65rem 0.8rem;
    border: 1px solid var(--control-edge);
    border-radius: var(--radius);
    background: var(--surface);
    color: var(--ink);
    font: inherit;
    font-size: max(16px, 1rem); /* never below 16px — avoids iOS focus auto-zoom */
  }
  textarea:focus, select:focus { border-color: var(--structure); }
  textarea { font-family: var(--font-mono); }
  .controls { display: flex; flex-wrap: wrap; gap: var(--space-xs); align-items: center; }
  .controls label { display: flex; gap: var(--space-2xs); align-items: center; color: var(--ink-soft); font-size: var(--step--1); }
  .cb { cursor: pointer; }
  .run { justify-self: start; align-self: flex-start; }
  .run:disabled { opacity: 0.55; cursor: default; }
  .options summary { display: inline-flex; align-items: center; min-block-size: 2.75rem; cursor: pointer; color: var(--ink-soft); font-weight: var(--weight-medium); }
  /* Focus lands here so a screen reader starts at the answer; it is not a control. */
  .result { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--space-xs); scroll-margin-block-start: 6rem; }
  .result:focus { outline: none; }

  /* Per-row receipts: icon + word + color (never color alone), the blocked
     ownership chain rendered as a chain. */
  .rows { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--space-2xs); }
  .row {
    display: grid;
    gap: var(--space-3xs);
    padding: var(--space-2xs) var(--space-sm);
    border: 1px solid var(--edge);
    border-inline-start: 2px solid var(--ok-edge);
    border-radius: var(--radius);
    background: var(--surface);
  }
  .row--blocked { border-inline-start-color: var(--danger-edge); background: var(--verdict-danger-bg); }
  .row--unchecked { border-inline-start-color: var(--warn-edge); }
  .row__why { font-size: var(--step--1); color: var(--ink-soft); }
  .row__head { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2xs); }
  .row__name { font-family: var(--font-mono); font-weight: var(--weight-bold); color: var(--ink); overflow-wrap: anywhere; }
  .row__eco { font-size: var(--step--1); color: var(--ink-soft); }
  .row__tag {
    margin-inline-start: auto;
    font-size: var(--step--1);
    font-weight: var(--weight-bold);
    color: var(--ok-text);
  }
  .row__tag.tag--bad { color: var(--danger-text); }
  .row__tag.tag--unsure { color: var(--warn-text); }
  .row__chain { font-family: var(--font-mono); font-size: var(--step--1); color: var(--ink-soft); overflow-wrap: anywhere; }
  .row__another { justify-self: start; display: inline-flex; align-items: center; min-block-size: 2.75rem; color: var(--structure); font-weight: var(--weight-medium); }
  .row__license { font-family: var(--font-mono); font-size: var(--step--1); color: var(--ink); }

  .note { color: var(--ink-soft); font-size: var(--step--1); margin: 0; }
  .dev { color: var(--ink-soft); font-size: var(--step--1); }
  .dev summary { cursor: pointer; font-weight: var(--weight-bold); color: var(--ink); }
  .dev pre {
    background: var(--surface-2);
    border: 1px solid var(--edge);
    border-radius: var(--radius);
    padding: var(--space-2xs) var(--space-sm);
    overflow-x: auto;
  }
  select { min-block-size: 2.75rem; }
</style>
