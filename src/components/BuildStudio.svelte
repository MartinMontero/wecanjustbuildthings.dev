<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { zipSync, strToU8 } from 'fflate';
  import { loadSession, updateSession, hasSession, isStarted, networksChanged, clearSession, restorableProtocols, STUDIO_PROTOCOLS, type BuildSession, type SessionStackItem, type SessionExtension, type SessionMentorReflection } from '../lib/build-session.ts';
  import { matchDependency } from '../../enforcement/matcher.ts';
  import type { ExcludedOrg, Ecosystem } from '../../enforcement/types.ts';
  import { detectSignals, pickQuestions, reflect, reflectFromResponse, type ConstraintId } from '../lib/mentor-engine.ts';
  import { chemistry, partnersOf } from '../lib/chemistry.ts';
  import { dependencyNote, eligibleForStack, advisoryRank, autoPickable, pinnedDependencies, receiptLine, hasVerifiedReceipt, uniqueNames, resolveSeed } from '../lib/studio-stack.ts';
  import { APP_FRAMEWORKS, NEED_CATEGORY } from '../lib/catalog-needs.ts';
  import { slugifySkill, skillToMd, type DraftSkill } from '../lib/skill-doc.ts';
  import { mentorPersonaSkill } from '../lib/mentor-persona.ts';
  import { buildGooseRecipe, recipeToYaml, skillToSubRecipe, skillSubRecipePath, type ExtensionAllowlist } from '../lib/goose-recipe.ts';
  import { recipeDeeplink, explainRecipe } from '../lib/goose-deeplink.ts';

  import type { CarriedPlan } from '../lib/handoff/carry.ts';
  import { STR, EXAMPLES, CAP_TEXT, MENTOR_STR, ADV, type Lang } from './studio/strings.ts';
  import StudioSteps from './studio/StudioSteps.svelte';
  import HandoffImport from './HandoffImport.svelte';

  /** planImport: whether this build offers "Bring a plan" (BuildPage.astro). */
  let { lang, planImport }: { lang: Lang; planImport: boolean } = $props();

  interface Item {
    /** What the Studio calls the tool: unique, so not always its package name. */
    name: string;
    /** The package name exactly as the catalog has it. Policy rules match on this. */
    packageName: string;
    url: string; ecosystem: string; category: string;
    protocols: string[]; license: string; verification: string; uses: number; desc: string; repo: string | null;
    licenseUrl?: string | null; commit?: string | null; verifiedAt?: string | null;
    advisory?: string | null; blockedReason?: string | null; providerAgnostic?: boolean; lockdownRecipe?: string | null;
    maintenance?: string; version?: string | null;
    /** How much of what it needs was read, and the version that was read. */
    deps?: string | null; checkedVersion?: string | null;
  }

  // ---------- i18n ----------
  const t = $derived(STR[lang]);
  const rtl = $derived(lang === 'ar');
  const home = $derived(lang === 'en' ? '' : `/${lang}`);

  // Interpolated/derived labels (house pattern — cf. CatalogExplorer's usedIn):
  // word order differs per locale, so these are functions, not flat keys.
  function ghSaveLabel(s: string): string {
    if (lang === 'es') return `Guardar “${s}” en GitHub`;
    if (lang === 'ar') return `احفظ «${s}» على GitHub`;
    return `Save “${s}” to GitHub`;
  }
  // Verification values are DATA ('verified'/'under_review'/'blocked'); the badge
  // text is localized while the vbadge--{value} class stays keyed on the data.
  function verificationLabel(v: string): string {
    return v === 'verified' ? t.vVerified : v === 'under_review' ? t.vUnderReview : v === 'blocked' ? t.vBlocked : v.replace('_', ' ');
  }

  // ---------- state ----------
  let items = $state<Item[]>([]);
  let policyOrgs = $state<ExcludedOrg[]>([]);
  let loading = $state(true);
  let step = $state<1 | 2 | 3>(1);
  // Where the builder is: the first choice, checking a plan, or the three steps.
  let view = $state<'begin' | 'plan' | 'steps'>(planImport ? 'begin' : 'steps');
  let plan = $state<BuildSession['plan']>(null);
  // A plan that arrived in a link: everything after #plan=. A new object each time,
  // so opening the same link twice reads it twice.
  let linked = $state<{ data: string } | null>(null);
  // A question that must be answered before saved work is cleared.
  let ask = $state<{ kind: 'over' } | { kind: 'replace'; plan: CarriedPlan } | null>(null);
  let projectName = $state('');
  let problem = $state('');
  let goal = $state('');
  let success = $state('');
  let protocols = $state<Set<string>>(new Set(['atproto']));
  let addQuery = $state('');
  let handoff = $state<'zip' | 'github' | 'goose'>('zip');
  // Builder's adjustments to the recommended blueprint: a swapped alternative per
  // piece, pieces switched off, and any extra tools added by hand (advanced).
  let swaps = $state<Record<string, string>>({});
  let removed = $state<Set<string>>(new Set());
  let extra = $state<Set<string>>(new Set());
  let seededTool = $state<string | null>(null);
  let seedLink: string | null = null;
  // Tools that are safe only with their lockdown recipe. They never enter a stack; the
  // ones the builder asked for are named, with a link to the recipe.
  type Locked = { name: string; url: string; desc: string; recipe: string };
  let lockedTools = $state<Locked[]>([]);
  let keptOut = $state<Locked[]>([]);
  // Slice B: the vetted Goose-extension allowlist (from /extensions.json) and the
  // extensions staged on the session — both feed the recipe serializer.
  let allowlist = $state<ExtensionAllowlist>({ byId: {} });
  let sessionExtensions = $state<SessionExtension[]>([]);

  const ALL_PROTOCOLS: string[] = [...STUDIO_PROTOCOLS];
  // Protocol names stay English in every language.
  const NETWORK: Record<string, string> = { atproto: 'AT Protocol', lightning: 'Lightning', cashu: 'Cashu' };
  const WAYS = ['zip', 'github', 'goose'] as const;
  const PROTO_PRIORITY: Record<string, string[]> = {
    atproto: ['@atproto/api', '@atcute/client'],
  };

  let restoredReflection: SessionMentorReflection | null = null;

  onMount(async () => {
    // Resume the persisted build session (the connective tissue): restore the
    // builder's intent + blueprint edits across reloads, and pick up a tool
    // seeded by the Catalog's "Build with this" — so nothing is ever re-asked.
    // Done BEFORE the catalog fetch so a late-resolving await can never clobber
    // restored input, and before the builder can type. The persistence $effect
    // stays inert until `loading` flips false, so this hydration is not echoed.
    if (hasSession()) {
      const s = loadSession();
      if (s.intent.projectName) projectName = s.intent.projectName;
      if (s.intent.problem) problem = s.intent.problem;
      if (s.intent.goal) goal = s.intent.goal;
      if (s.intent.success) success = s.intent.success;
      // Restore only protocols the Studio still offers; keep the AT Protocol
      // default when nothing valid remains.
      const restoredProtocols = restorableProtocols(s.intent.protocols, ALL_PROTOCOLS);
      if (restoredProtocols.length) protocols = new Set(restoredProtocols);
      if (Object.keys(s.adjustments.swaps).length) swaps = { ...s.adjustments.swaps };
      if (s.adjustments.removed.length) removed = new Set(s.adjustments.removed);
      if (s.adjustments.extra.length || s.seededTool) {
        const ex = new Set(s.adjustments.extra);
        if (s.seededTool) { ex.add(s.seededTool); seededTool = s.seededTool; }
        extra = ex;
      }
      if (s.intent.answers && Object.keys(s.intent.answers).length) mentorAnswers = { ...(s.intent.answers as Record<string, string>) };
      if (s.skills?.length) {
        authoredSkills = s.skills.map((sk) => ({ name: sk.name, description: sk.description, method: sk.steps ?? [], source: sk.source }));
        for (const sk of authoredSkills) addSkill(sk);
      }
      if (s.handoff) handoff = s.handoff as typeof handoff;
      sessionExtensions = s.extensions ?? [];
      restoredReflection = s.mentorReflection;
      plan = s.plan ?? null;
      if (isStarted(s) || s.movement > 1) { step = Math.min(s.movement, 3) as 1 | 2 | 3; view = 'steps'; }
    }
    openFromSearch();
    openFromHash();
    window.addEventListener('hashchange', openFromHash);

    // Only fully verified tool entries are eligible for a generated stack (#4):
    // the catalog shows under_review / blocked / dataset entries, but the Studio
    // must never fold a dataset or a blocked entry into a stack.
    try { const res = await fetch('/catalog.json'); const all: (Omit<Item, 'packageName'> & { kind?: string })[] = await res.json();
      const names = uniqueNames(all);
      items = all.filter(eligibleForStack).map((i) => ({ ...i, packageName: i.name, name: names.get(i.url) ?? i.name }));
      lockedTools = all.flatMap((i) => (i.lockdownRecipe ? [{ name: names.get(i.url) ?? i.name, url: i.url, desc: i.desc, recipe: i.lockdownRecipe }] : []));
      const seeded = seedLink ? resolveSeed(seedLink, all) : null;
      keptOut = lockedTools.filter((l) => l.name === seeded || extra.has(l.name));
      if (keptOut.length) {
        const out = new Set(keptOut.map((l) => l.name));
        extra = new Set([...extra].filter((n) => !out.has(n)));
        if (seededTool && out.has(seededTool)) seededTool = null;
      }
      addSeed(seeded); } catch { /* offline */ }
    // Load the same excluded-org policy the dependency checker uses, so the
    // Studio can re-verify its own assembled stack in-browser (Movement 4).
    try { const pr = await fetch('/policy.json'); policyOrgs = (await pr.json()).orgs ?? []; } catch { /* offline: stack stays unverified in-browser, flow still works */ }
    try { const er = await fetch('/extensions.json'); allowlist = await er.json(); } catch { /* offline: empty allowlist, recipe still valid */ }

    // Re-surface the structured reflection imported in a previous session (it persisted
    // in the session object). Mapped here, AFTER `items` resolves, so proposals gate
    // against the same catalog the live paste flow uses. Keeps the "survives
    // reload" promise whole; the applied-state checkmarks reset, but the stack edits
    // those clicks produced (removed/extra) were themselves persisted.
    if (restoredReflection && restoredReflection.proposals.length) {
      aiProposals = reflectionToProposals(restoredReflection);
      aiReflected = aiProposals.length > 0;
    }
    loading = false;
    // Saving starts now, so a reload no longer needs the tool in the address,
    // unless the catalog did not load: then a reload can still add it.
    if (seedLink && items.length) { seedLink = null; cleanAddress(); }
  });

  /** Links that open the Studio at a certain place. Read before the catalog loads,
   *  so nothing the builder does in the meantime is overwritten. */
  function openFromSearch() {
    const params = new URLSearchParams(location.search);
    const gh = params.get('gh');
    if (gh === 'connected' || gh === 'error' || gh === 'unconfigured') {
      handoff = 'github'; step = 3; view = 'steps';
      if (gh === 'connected') ghConnected = true;
      else if (gh === 'error') ghResult = `error:${t.ghError}`;
      else ghConfigured = false;
    }
    // "Build with this" in the Catalog lands here as ?seed=<the tool's page or name>:
    // open at the blueprint, and add the tool once the catalog says which it is.
    seedLink = params.get('seed');
    if (seedLink) { step = 2; view = 'steps'; }
  }
  function addSeed(name: string | null) {
    if (!name || !items.some((i) => i.name === name)) return;
    extra = new Set(extra).add(name);
    seededTool = name;
  }
  function openFromHash() {
    // The first link is taken out of the address by BuildPage.astro, before the
    // Studio starts. A later one, in the same tab, arrives here.
    const w = window as Window & { __wcbPlanLink?: string };
    let data = w.__wcbPlanLink;
    delete w.__wcbPlanLink;
    if (location.hash.startsWith('#plan=')) {
      data = location.hash.slice(6);
      history.replaceState(null, '', location.pathname + location.search);
    }
    if (planImport && data !== undefined) { linked = { data }; view = 'plan'; ask = null; }
    if (planImport && location.hash === '#handoff-head') {
      view = 'plan';
      history.replaceState(null, '', location.pathname + location.search);
    }
  }

  function cleanAddress() { if (location.search) history.replaceState(null, '', location.pathname); }

  // Persist intent + blueprint edits to the build session on every change, so
  // the builder's progress survives reloads and travels to the other movements.
  // (Path A: deterministic and entirely on-device — no network, no model.)
  $effect(() => {
    if (loading) return;
    const intent = {
      projectName, problem, goal, success, protocols: [...protocols],
    };
    const adjustments = { swaps: { ...swaps }, removed: [...removed], extra: [...extra] };
    const method = handoff;
    const stack = sessionStack.map((it) => ({ ...it, receipt: it.receipt ? { ...it.receipt } : undefined }));
    const answers = { ...mentorAnswers };
    // The reflected-back problem: the builder's words + the constraints the
    // Mentor Engine derived from them (deterministic). Feeds the spec.
    const converged = reflection.constraints.length
      ? { statement: problem.trim(), constraints: reflection.constraints.map((c) => m.c[c]), signals: reflection.signals }
      : null;
    const skills = authoredSkills.map((sk) => ({ name: slugifySkill(sk.name), description: sk.description, source: sk.source, steps: sk.method, body: skillToMd(sk) }));
    const movement = (step >= 3 ? 4 : step) as 1 | 2 | 3 | 4;
    const fromPlan = plan ? { briefId: plan.briefId, leftOut: plan.leftOut.map((l) => ({ ...l })) } : null;
    updateSession((s) => ({
      ...s,
      intent: { ...s.intent, ...intent, answers },
      converged,
      adjustments,
      handoff: method,
      stack,
      skills,
      seededTool,
      movement,
      plan: fromPlan,
    }));
  });

  const slug = $derived((projectName || 'my-app').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'my-app');
  const protoList = $derived([...protocols].filter((p) => p !== 'general'));
  const primaryNames = $derived(new Set([...protocols].map((p) => PROTO_PRIORITY[p]?.[0]).filter(Boolean)));

  // ---------- the recommendation engine (the "blueprint") ----------
  // Reads the plain-English description and assembles a small, wired-together set
  // of real catalog tools — the few pieces a project like this actually needs,
  // each with a role, a reason, and how it connects. The builder never has to
  // know the tools by name or browse thousands of entries.
  interface CapDef { id: string; always?: boolean; protoOnly?: boolean; detect?: RegExp; names?: (p: Set<string>) => string[]; category?: string; }
  const CAP_DEFS: CapDef[] = [
    { id: 'connect', protoOnly: true,
      names: (p) => [...(p.has('atproto') ? ['@atproto/api', '@atcute/client'] : [])] },
    { id: 'app', always: true, names: () => [...APP_FRAMEWORKS], category: NEED_CATEGORY.app },
    { id: 'identity', detect: /\b(log ?in|login|sign[- ]?in|account|identit|profile|member|auth|\bkey)/i, category: NEED_CATEGORY.identity },
    { id: 'privacy', detect: /\b(privat|anonym|secure|encrypt|confidential|protect|sensitive|expos|surveil)/i, category: NEED_CATEGORY.privacy },
    { id: 'storage', detect: /\b(store|saved?|database|record|archive|document|history|track|list|directory|inventory)\b/i, category: NEED_CATEGORY.storage },
    { id: 'payments', detect: /\b(pay|paid|tip|donat|fund|wallet|money|invoice|sats|bitcoin|lightning|support)\b/i, category: NEED_CATEGORY.payments },
    { id: 'hosting', detect: /\b(server|back ?end|backend|relay|host|deploy|\bapi\b|self-host|infrastructure)\b/i, category: NEED_CATEGORY.hosting },
  ];

  function protoMatch(it: Item): number { let n = 0; for (const p of protocols) if (it.protocols.includes(p)) n += 1; return n; }
  function pickPool(names: string[] | undefined, category: string | undefined, taken: Set<string>): Item[] {
    const pool: Item[] = [];
    if (names) for (const nm of names) { const it = items.find((x) => x.name.toLowerCase() === nm.toLowerCase()); if (it && !taken.has(it.name) && !pool.includes(it)) pool.push(it); }
    if (category) {
      const cat = items
        .filter((x) => x.category === category && !taken.has(x.name) && !pool.includes(x))
        // All items are already verified (#4); prefer non-advisory tools so a
        // Meta-origin entry is never the default pick when a clean one exists.
        .sort((a, b) => protoMatch(b) - protoMatch(a) || advisoryRank(a) - advisoryRank(b) || b.uses - a.uses || a.name.localeCompare(b.name));
      pool.push(...cat);
    }
    return pool;
  }

  interface Piece { capId: string; role: string; why: string; connects: string; item: Item; alts: Item[]; }
  const blueprint = $derived.by<Piece[]>(() => {
    if (!items.length) return [];
    const tx = `${problem} ${goal} ${success}`.toLowerCase();
    const taken = new Set<string>();
    const pieces: Piece[] = [];
    for (const def of CAP_DEFS) {
      if (pieces.length >= 6) break;
      if (def.protoOnly && !protoList.length) continue;
      const want = def.always || (def.protoOnly && protoList.length > 0) || (def.detect ? def.detect.test(tx) : false);
      if (!want) continue;
      const pool = pickPool(def.names?.(protocols), def.category, taken);
      if (!pool.length) continue;
      // Default to the first non-advisory option so a Meta/OpenAI/xAI-origin tool
      // (e.g. react) is never auto-selected; advisory tools remain as alternatives.
      let item = pool.find(autoPickable) ?? pool[0]!;
      const sw = swaps[def.id];
      if (sw) { const s = pool.find((x) => x.name === sw) ?? items.find((x) => x.name === sw); if (s) item = s; }
      // A swap target could collide with a tool an earlier piece already took (the
      // items.find fallback bypasses `taken`); fall back to this pool's default.
      if (taken.has(item.name)) item = pool.find(autoPickable) ?? pool[0]!;
      const alts = pool.filter((x) => x.name !== item.name).slice(0, 3);
      taken.add(item.name);
      const txt = (CAP_TEXT[lang] ?? CAP_TEXT.en)[def.id] ?? CAP_TEXT.en[def.id]!;
      pieces.push({ capId: def.id, role: txt.role, why: txt.why, connects: txt.connects, item, alts });
    }
    return pieces;
  });

  // The final tool set (drives every generated artifact): the blueprint pieces
  // still switched on, plus anything added by hand.
  const chosen = $derived.by(() => {
    const s = new Set<string>();
    for (const p of blueprint) if (!removed.has(p.capId)) s.add(p.item.name);
    for (const n of extra) s.add(n);
    return s;
  });
  const chosenItems = $derived(items.filter((it) => chosen.has(it.name)));
  // Tools the builder added by hand or seeded from the Catalog — shown in the
  // blueprint as their own pieces (not just checkboxes), with full evidence.
  const extraItems = $derived(items.filter((it) => extra.has(it.name) && !blueprint.some((p) => !removed.has(p.capId) && p.item.name === it.name)));

  // ---- Movement 2/4: receipts travel + in-browser policy re-verification ----
  // Map a catalog Item into a session stack entry carrying its license-at-commit
  // receipt + advisory, so the evidence travels with the tool into the blueprint
  // and the handoff artifacts — never asking the builder to take a README's word.
  function stackItemFrom(capId: string, reason: string, it: Item): SessionStackItem {
    return {
      capId, name: it.name, reason, catalogUrl: it.url,
      receipt: {
        license: it.license,
        commitSha: it.commit ?? null,
        sourceUrl: it.licenseUrl ?? null,
        verification: it.verification,
        advisory: it.advisory ?? null,
      },
    };
  }
  const sessionStack = $derived.by<SessionStackItem[]>(() => {
    const out: SessionStackItem[] = [];
    for (const p of blueprint) if (!removed.has(p.capId)) out.push(stackItemFrom(p.capId, p.why, p.item));
    for (const name of extra) {
      const it = items.find((x) => x.name === name);
      if (it && !out.some((s) => s.name === it.name)) out.push(stackItemFrom('extra', it.desc, it));
    }
    return out;
  });
  // Re-run the shared exclusion policy on the assembled stack, in the browser —
  // the same matchDependency() the dependency checker and the CLI engine use.
  // The catalog is already enforced at build, so this should always be clean.
  // The result is SURFACED (a ✓ badge in the blueprint) and ENFORCED (a match
  // pauses the handoff step) — the live guarantee that what the builder downloads
  // is not owned by a blocked company. If /policy.json can't load, policyOrgs stays empty and no
  // claim is made either way; the build-time CI engine remains the authority.
  const policyMatches = $derived.by(() => {
    if (!policyOrgs.length) return [] as Array<{ name: string; org: string }>;
    const hits: Array<{ name: string; org: string }> = [];
    for (const it of chosenItems) {
      for (const m of matchDependency({ name: it.packageName, ecosystem: it.ecosystem as Ecosystem, source_file: 'studio' }, policyOrgs)) {
        hits.push({ name: it.name, org: m.org_key });
      }
    }
    return hits;
  });
  // "Clean" is only claimable over a NON-EMPTY stack — a failed catalog load or
  // an emptied blueprint must not render a vacuous ✓.
  const policyClean = $derived(policyOrgs.length > 0 && chosenItems.length > 0 && policyMatches.length === 0);

  // ---------- Movement 1: the live Mentor Engine (deterministic) ----------
  // Localized prompts/options/constraint phrases for the engine's IDs. The logic
  // lives in src/lib/mentor-engine.ts (model-free); this is only presentation.

  let mentorAnswers = $state<Record<string, string>>({});
  const signals = $derived(detectSignals(`${problem} ${goal} ${success}`, [...protocols]));
  const mentorQuestions = $derived(problem.trim().length > 8 ? pickQuestions(signals, mentorAnswers) : []);
  const reflection = $derived(problem.trim().length > 8 ? reflect(signals, mentorAnswers) : { signals: [], constraints: [] as ConstraintId[] });
  const m = $derived(MENTOR_STR[lang] ?? MENTOR_STR.en);
  function answerMentor(qid: string, oid: string) { mentorAnswers = { ...mentorAnswers, [qid]: oid }; }

  // Clear the whole build session, so the saved draft is never a trap.
  function clearAll() {
    clearSession();
    seedLink = null;
    projectName = ''; problem = ''; goal = ''; success = '';
    protocols = new Set(['atproto']); swaps = {}; removed = new Set(); extra = new Set();
    keptOut = []; seededTool = null; mentorAnswers = {}; authoredSkills = []; customSkills = {}; sessionExtensions = [];
    aiProposals = []; aiApplied = new Set(); aiReflected = false; aiError = ''; agentResponse = '';
    handoff = 'zip'; step = 1; plan = null; ghResult = ''; restoredReflection = null;
    addQuery = ''; skName = ''; skDesc = ''; skSteps = ''; skSource = '';
    // Files kept for a GitHub sign-in belong to the project that was just cleared.
    try { sessionStorage.removeItem('wcb_files'); sessionStorage.removeItem('wcb_slug'); } catch { /* storage off */ }
    cleanAddress();
  }

  // ---------- moving between screens ----------
  const started = $derived(Boolean(problem.trim() || projectName.trim() || goal.trim() || success.trim() || extra.size || removed.size || Object.keys(swaps).length || authoredSkills.length || Object.keys(customSkills).length || plan || networksChanged([...protocols])));
  let root = $state<HTMLElement | null>(null);
  /** Show the new screen from its top and tell screen readers what it is. */
  async function show(v: typeof view, n: 1 | 2 | 3 = step) {
    view = v; step = n; ask = null;
    // ?gh= says "open step 3". Once the builder moves on, a reload must not.
    if (v !== 'steps' || n !== 3) { if (!loading && !seedLink) cleanAddress(); }
    await tick();
    root?.scrollIntoView({ block: 'start' });
    root?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
  }
  async function askFirst(q: NonNullable<typeof ask>) {
    ask = q;
    await tick();
    root?.querySelector<HTMLElement>('.ask h3')?.focus();
  }
  function takePlan(p: CarriedPlan) {
    if (started) askFirst({ kind: 'replace', plan: p });
    else usePlan(p);
  }
  function usePlan(p: CarriedPlan) {
    clearAll();
    ({ projectName, problem, goal, success } = p.intent);
    extra = new Set(p.tools);
    plan = { briefId: p.briefId, leftOut: p.leftOut };
    show('steps', 1);
  }
  function answerYes() {
    if (ask?.kind === 'replace') usePlan(ask.plan);
    else { clearAll(); show(planImport ? 'begin' : 'steps', 1); }
  }
  async function answerKeep() {
    if (ask?.kind === 'replace') { show('steps'); return; }
    ask = null;
    await tick();
    root?.querySelector<HTMLElement>('.start-over')?.focus();
  }
  const leftHead = $derived(plan ? (plan.leftOut.length === 1 ? t.leftOne : t.leftMany.replace('{n}', plan.leftOut.length.toLocaleString(lang))) : '');
  const leftWhy = (s: string) => (t.left as Record<string, string>)[s] ?? t.left.unchecked;

  /** Grow a box to fit its text, so long words are never hidden inside it. */
  function grow(el: HTMLTextAreaElement, _text: string) {
    const fit = () => {
      if (!el.scrollHeight) return; // inside a closed fold-out: measured when it opens
      el.style.blockSize = 'auto';
      el.style.blockSize = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
    };
    const seen = new ResizeObserver(fit);
    seen.observe(el);
    fit();
    return { update: fit, destroy: () => seen.disconnect() };
  }

  // ---------- Movement 2: advisories + deterministic chemistry ----------
  const adv = $derived(ADV[lang] ?? ADV.en);
  function advisoriesFor(it: Item): string[] {
    const out: string[] = [];
    if (it.advisory === 'meta') out.push(adv.metaOrigin);
    if (it.maintenance === 'dormant') out.push(adv.dormant);
    if (it.maintenance === 'abandoned') out.push(adv.abandoned);
    if (it.providerAgnostic) out.push(adv.providerPicker);
    if (it.deps === 'none' || it.deps === 'partial') out.push(adv.unread);
    return out;
  }
  const stackTools = $derived.by(() => {
    const out: { name: string; capId: string; category?: string; ecosystem?: string; protocols?: string[] }[] = [];
    for (const p of blueprint) if (!removed.has(p.capId)) out.push({ name: p.item.name, capId: p.capId, category: p.item.category, ecosystem: p.item.ecosystem, protocols: p.item.protocols });
    for (const name of extra) { const it = items.find((x) => x.name === name); if (it) out.push({ name: it.name, capId: 'extra', category: it.category, ecosystem: it.ecosystem, protocols: it.protocols }); }
    return out;
  });
  const chem = $derived(chemistry(stackTools));

  // Advanced escape hatch: search the full catalog by hand.
  const addResults = $derived.by(() => {
    const q = addQuery.trim().toLowerCase();
    return q ? items.filter((it) => `${it.name} ${it.desc}`.toLowerCase().includes(q)).slice(0, 8) : ([] as Item[]);
  });

  const lockedResults = $derived.by(() => {
    const q = addQuery.trim().toLowerCase();
    return q ? lockedTools.filter((it) => `${it.name} ${it.desc}`.toLowerCase().includes(q)) : [];
  });

  function toggleProto(p: string) { const n = new Set(protocols); n.has(p) ? n.delete(p) : n.add(p); protocols = n; swaps = {}; removed = new Set(); }
  function togglePiece(capId: string) { const n = new Set(removed); n.has(capId) ? n.delete(capId) : n.add(capId); removed = n; }
  function swapPiece(capId: string, name: string) { swaps = { ...swaps, [capId]: name }; const n = new Set(removed); n.delete(capId); removed = n; }
  function toggleTool(name: string) { const n = new Set(extra); n.has(name) ? n.delete(name) : n.add(name); extra = n; }

  // ---------- generated artifacts ----------
  const constitution = $derived(`# Project constitution — ${projectName || slug}

Binding on every spec, plan, and task. Agents read this first and do not override
it without explicit human consent.

## Article 0 — Intent (the goal behind the work)
This project exists to: ${goal || problem || '<state the real goal>'}.
Success means: ${success || '<define success at the level of purpose, not task completion>'}.
Optimize for this intent, never a convenient proxy. When a task conflicts with this
goal, the goal wins — surface the conflict instead of silently trading it away.

## Article I — Provider exclusion (non-negotiable)
No dependency, directly or transitively, may be owned by Meta, OpenAI, or xAI, and
no code may call their endpoints. Enforce before every commit:
    npm run enforce
Any AI assistance must use a permitted, bring-your-own-key provider (Anthropic,
DeepSeek, Kimi, OpenRouter, or local Ollama).

## Article II — Licensing
Every dependency carries an OSI-approved license, verified at a commit.

## Article III — Protocol correctness
${protoList.length ? protoList.map((p) => `- ${p}: follow its spec; surface auth failures; use audited crypto.${p === 'atproto' ? ' Use @atproto/api as the primary SDK; prefer OAuth (DPoP) over App Passwords.' : ''}`).join('\n') : "- Follow each protocol's spec; surface auth failures; use audited crypto."}

## Article IV — Operational discipline (the long-tail rules)
- Rate limiting on every public endpoint, from day one.
- Authentication paths are tested.
- No silent failures on the trust path (signing, auth, key handling).
- Minimize user data; store keys client-side; never route user content through a third-party model.

## Article V — Verifiability
Ship a stable, auditable artifact: pinned dependencies with their license status
on record, a real license, and a green enforcement run.

## Article VI — The builder's methods (skills)
Read every \`skills/*.SKILL.md\` before acting. These encode the builder's own
methods, field guides, and operating procedures — follow them as written; do not
quietly substitute your own approach. If a skill conflicts with a task, surface
the conflict and ask. (Generate skills from your own manuals with the
knowledge-to-skills-pipeline.)
`);

  const spec = $derived(`# Spec: ${projectName || slug}

## Problem
${problem || '<the community problem in one paragraph>'}

## Goal behind it (intent)
${goal || '<the real objective — not a convenient proxy>'}

## Success looks like
${success || '<the non-negotiable success criteria>'}
${reflection.constraints.length ? `
## Non-negotiable constraints (surfaced by the Socratic intake)
${reflection.constraints.map((c) => `- ${m.c[c]}`).join('\n')}
` : ''}
## Protocols
${protoList.length ? protoList.join(', ') : 'general'}

## Stack (none is made by Meta, OpenAI or xAI, except where marked; ★ = license verified at a commit; the rest are still under review)
${chosenItems.map((it) => `- ${it.verification === 'verified' ? '★ ' : ''}${it.name} (${it.ecosystem}, ${it.license}${hasVerifiedReceipt(it) ? `, license @ ${it.commit!.slice(0, 7)}` : ''})${it.advisory ? ` [${it.advisory}-origin advisory; permissively licensed]` : ''}${unreadNote(it)} — ${it.desc}`).join('\n') || '- <select tools>'}
`);

  /** Travels into the files, so an unread tool is never passed on as a clean one. */
  function unreadNote(it: Item): string {
    const note = dependencyNote(it);
    return note ? ` [${note}]` : '';
  }
  const jsDeps = $derived(chosenItems.filter((it) => it.ecosystem === 'js'));
  const otherDeps = $derived(chosenItems.filter((it) => it.ecosystem !== 'js'));

  // #3 — pin each JS dep to the version whose dependencies we checked (or the one
  // on its catalog entry) instead of unbounded `latest`. This is a
  // pure client-side read of already-loaded catalog data — no per-dependency
  // network call, so the user's stack composition never leaves the browser.
  const packageJson = $derived(JSON.stringify({
    name: slug, version: '0.1.0', private: true, type: 'module',
    engines: { node: '>=22.12.0' },
    scripts: { enforce: 'node scripts/enforce.mjs' },
    dependencies: pinnedDependencies(jsDeps),
  }, null, 2) + '\n');

  // A self-contained policy check that ships INSIDE the starter, so the command
  // the docs tell people to run actually exists (#3). No extra deps: it fetches
  // the live excluded-org policy and fails on any direct Meta/OpenAI/xAI dep.
  const enforceScript = `#!/usr/bin/env node
// Policy check for this starter — fetches the live excluded-organizations policy
// from wecanjustbuildthings.dev and fails if any DIRECT dependency is owned by
// Meta, OpenAI, or xAI. (The full multi-layer engine, incl. transitive scanning,
// lives at the site; this is the Layer-1 direct check — enough to keep a starter
// honest. Run before every commit: npm run enforce)
import { readFileSync } from 'node:fs';

const POLICY_URL = 'https://wecanjustbuildthings.dev/policy.json';
const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
const deps = Object.keys({ ...(pkg.dependencies ?? {}), ...(pkg.devDependencies ?? {}) });

const res = await fetch(POLICY_URL).catch(() => null);
if (!res || !res.ok) {
  console.error('Could not fetch the policy from ' + POLICY_URL + ' — check your connection and retry.');
  process.exit(1);
}
const { orgs } = await res.json();

const findings = [];
for (const dep of deps) {
  const name = dep.toLowerCase();
  for (const org of orgs) {
    const scopes = (org.npm_scopes ?? []).map((s) => s.toLowerCase());
    const packages = (org.npm_packages ?? []).map((s) => s.toLowerCase());
    if (packages.includes(name) || scopes.some((s) => name === s || name.startsWith(s + '/'))) {
      findings.push(dep + ' -> ' + (org.key ?? org.display_name));
    }
  }
}

if (findings.length) {
  console.error('\\u2717 Excluded-org dependencies found (Meta/OpenAI/xAI):');
  for (const f of findings) console.error('  - ' + f);
  process.exit(1);
}
console.log('\\u2713 ' + deps.length + ' direct dependencies clean - no Meta/OpenAI/xAI.');
`;

  const agentPrompt = $derived(`You are building "${projectName || slug}".

PROBLEM: ${problem || '<the community problem>'}
GOAL BEHIND IT (optimize for this, not a proxy): ${goal || problem || '<the real objective>'}
SUCCESS LOOKS LIKE: ${success || '<the non-negotiable success criteria>'}
PROTOCOLS: ${protoList.length ? protoList.join(', ') : 'general'}

RULES (binding — see constitution.md):
- Read .specify/memory/constitution.md FIRST and never violate it.
- Read skills/*.SKILL.md and follow the builder's own methods exactly; if a skill conflicts with a task, surface it and ask.
- Use ONLY these dependencies (none is made by Meta, OpenAI or xAI, except where marked). ★ = license verified at a commit; the rest are still under review — prefer ★ where a choice exists:
${chosenItems.map((it) => `    - ${it.verification === 'verified' ? '★ ' : ''}${it.name} (${it.ecosystem})${it.advisory ? ` [${it.advisory}-origin advisory]` : ''}${receiptLine(it, 'plain')}${unreadNote(it)}`).join('\n') || '    - <none selected>'}
${protocols.has('atproto') ? '- For AT Protocol, use @atproto/api as the primary SDK; prefer OAuth (DPoP) over App Passwords.\n' : ''}- No dependency or provider owned by Meta, OpenAI, or xAI — directly or transitively.
- Run \`npm run enforce\` before every commit. Add rate
  limiting, test auth paths, and never swallow trust-path errors.

Start by writing specs/001-${slug}/plan.md from the spec, then tasks.md, then implement task by task, keeping each change green.`);

  // Movement 4 — the Goose recipe, assembled by the pure serializer (Slice B): the
  // agent prompt + a Catalog-allowlisted extension set + a forced response.json_schema,
  // model-agnostic (the user's Goose config picks the model). The builder's own skills
  // (Slice E) ride two ways, because Goose sub_recipes are path-based files:
  //   • ZIP   → skills as standalone sub-recipe FILES, referenced via sub_recipes (paths
  //             resolve on disk).
  //   • LINK  → skills folded INLINE into instructions, so the deeplink stays self-contained
  //             (a URL carries no files). May grow it past budget → copy/download fallback.
  const gooseInput = $derived({
    title: projectName || slug, slug, prompt: agentPrompt,
    extensions: sessionExtensions, persona: mentorPersonaSkill(lang), skills: authoredSkills,
  });
  const gooseRecipeObj = $derived(buildGooseRecipe(gooseInput, allowlist, { skills: 'subrecipes' }));
  const gooseRecipe = $derived(recipeToYaml(gooseRecipeObj));
  const gooseLinkObj = $derived(buildGooseRecipe(gooseInput, allowlist, { skills: 'inline' }));
  const gooseLink = $derived(recipeDeeplink(gooseLinkObj));
  const gooseExplain = $derived(explainRecipe(gooseLinkObj));

  const readme = $derived(`# ${projectName || slug}

${problem || 'An open-source project.'}

Scaffolded by wecanjustbuildthings.dev — every dependency's name and maker is checked
against the Meta/OpenAI/xAI exclusion policy. Where we could not read everything a tool
needs, its line says so.

## Stack
${chosenItems.map((it) => `- [${it.name}](${it.repo || it.url}) — ${it.desc}${receiptLine(it, 'markdown')}${unreadNote(it)}`).join('\n') || '- (none)'}

## Build it with an agent
1. Configure your agent (Goose or Claude Code) with a permitted, BYOK provider.
2. Paste AGENT_PROMPT.txt (or open .specify/).
3. Keep every change green: \`npm run enforce\`

## Your methods (skills)
Put your own know-how in \`skills/*.SKILL.md\` and the agent will follow it.
Generate skills from your manuals with the knowledge-to-skills-pipeline — see
https://wecanjustbuildthings.dev/guides/knowledge-to-skills/

## Non-JS dependencies
${otherDeps.map((it) => `- ${it.name} (${it.ecosystem})`).join('\n') || '- (none)'}
`);

  // The skills/ folder turns the builder's own know-how into instructions the
  // agent follows. Populated from their manuals via the knowledge-to-skills-pipeline.
  const skillsReadme = `# skills/

Drop your agent skills here as \`*.SKILL.md\` files. Each one teaches your agent
one of YOUR methods — a field guide, an SOP, a checklist — so it works your way,
every time, instead of guessing.

Your constitution and AGENT_PROMPT already tell the agent to read this folder
first and follow these methods.

Generate skills from your own manuals and guides with the knowledge-to-skills-pipeline:
https://github.com/MartinMontero/knowledge-to-skills-pipeline

See https://wecanjustbuildthings.dev/guides/knowledge-to-skills/ for the full how-to.
Format: YAML frontmatter (name, description, attribution) + your method in plain
language. See example.SKILL.md.
`;
  const skillExample = `---
name: example-method
description: Replace this with one of your own methods — a checklist, an SOP, a field-guide procedure.
attribution:
  source: "Where this knowledge comes from (a manual, a person, a toolkit)"
  license: CC-BY-SA-4.0
---

# Example: your method, written once

Write your method in plain steps. The agent follows it exactly.

1. State the first step the way you'd tell a new member.
2. Note anything that must NEVER happen (privacy, safety, trust).
3. End with how you know it was done right.

Delete this file once you've added your real skills (generate them from your
manuals with the knowledge-to-skills-pipeline).
`;

  function starterFiles(): Record<string, string> {
    const files: Record<string, string> = {
      'README.md': readme,
      'package.json': packageJson,
      'scripts/enforce.mjs': enforceScript,
      'AGENT_PROMPT.txt': agentPrompt,
      '.specify/memory/constitution.md': constitution,
      [`specs/001-${slug}/spec.md`]: spec,
      [`${slug}.goose-recipe.yaml`]: gooseRecipe,
      '.claude/CLAUDE.md': `# Project context\n\nRead @.specify/memory/constitution.md first; read skills/*.SKILL.md and follow them; run \`npm run enforce\` before committing.\n`,
      'skills/README.md': skillsReadme,
      // The mentor persona (Slice D): the Socratic-mentor frame for file-based agents
      // (Claude Code reads skills/*.SKILL.md); the deeplink recipe carries it inline.
      'skills/mentor.SKILL.md': skillToMd(mentorPersonaSkill(lang)),
      // The example is just a placeholder; once the builder has real skills, ship those instead.
      ...(skillCount ? {} : { 'skills/example.SKILL.md': skillExample }),
      ...customSkills,
      // Slice E: each authored skill ALSO as a standalone Goose sub-recipe file, referenced
      // by the main recipe's sub_recipes (so Goose runs the method as a vetted sub-task).
      // SKILL.md (above) serves file-based agents; the sub-recipe serves Goose.
      ...Object.fromEntries(authoredSkills.map((s) => [skillSubRecipePath(s), recipeToYaml(skillToSubRecipe(s))])),
    };
    return files;
  }

  let copied = $state('');
  async function copy(label: string, text: string) {
    try { await navigator.clipboard.writeText(text); copied = label; setTimeout(() => (copied = ''), 1500); } catch { copied = ''; }
  }
  function blobDownload(name: string, text: string, type = 'text/plain') {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type }));
    a.download = name; a.click(); URL.revokeObjectURL(a.href);
  }
  function downloadZip() {
    const files: Record<string, Uint8Array> = {};
    for (const [p, c] of Object.entries(starterFiles())) files[p] = strToU8(c);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([zipSync(files, { level: 6 })], { type: 'application/zip' }));
    a.download = `${slug}-starter.zip`; a.click(); URL.revokeObjectURL(a.href);
  }

  // ---------- GitHub one-click ----------
  let ghConfigured = $state<boolean | null>(null);
  let ghConnected = $state(false);
  let ghBusy = $state(false);
  let ghResult = $state('');
  $effect(() => {
    if (handoff === 'github' && ghConfigured === null) {
      fetch('/api/github/status').then((r) => r.json()).then((d) => (ghConfigured = !!d.configured)).catch(() => (ghConfigured = false));
    }
  });
  function ghConnect() {
    sessionStorage.setItem('wcb_files', JSON.stringify(starterFiles()));
    sessionStorage.setItem('wcb_slug', slug);
    location.href = `/api/github/start?redirect=${encodeURIComponent(location.pathname)}`;
  }
  async function ghCreate() {
    ghBusy = true; ghResult = '';
    const files = JSON.parse(sessionStorage.getItem('wcb_files') || JSON.stringify(starterFiles()));
    const repo = sessionStorage.getItem('wcb_slug') || slug;
    try {
      const res = await fetch('/api/github/create', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ repo, files }) });
      const d = await res.json();
      ghResult = d.url ? `created:${d.url}` : `error:${d.error || 'failed'}`;
    } catch (e) { ghResult = `error:${e}`; } finally { ghBusy = false; }
  }

  // ---------- Refine with your agent: import the structured suggestions your OWN Goose
  // run produced (response.json_schema), reflect over them deterministically (no model
  // call — Path A), and let the builder apply each to the stack. ----------
  interface Proposal { action: 'add' | 'remove'; name: string; why: string }
  let aiError = $state('');
  let aiProposals = $state<Proposal[]>([]);
  let aiApplied = $state<Set<number>>(new Set());
  let agentResponse = $state('');
  let aiReflected = $state(false);
  let customSkills = $state<Record<string, string>>({});
  const STARTER_SKILLS: DraftSkill[] = [
    { name: 'tenant-intake', description: 'Take a housing or eviction report without exposing the tenant.', source: 'Tenant-organizing field practice',
      method: [
        'Use a chosen handle, never a legal name, until trust is established.',
        'Record the building and the issue — not the unit number — at first contact.',
        'Encrypt every record; only two named organizers hold the key.',
        'Ask, in the tenant’s own words, what they want to happen next.',
        'Never share identifying details outside the two key-holders without consent.',
      ] },
    { name: 'safe-data-handling', description: 'Hold sensitive community data so it can’t be turned against people.', source: 'Movement data-minimization practice',
      method: [
        'Collect the minimum — if you don’t need it, don’t store it.',
        'Encrypt at rest and in transit; keep keys client-side, never on a shared server.',
        'Name exactly who can access what, and review that list regularly.',
        'Support deletion on request and on a schedule.',
        'Assume anything you keep could be subpoenaed — design as if it will be.',
      ] },
  ];
  function addSkill(s: DraftSkill) {
    customSkills = { ...customSkills, [`skills/${slugifySkill(s.name)}.SKILL.md`]: skillToMd(s) };
  }
  const skillCount = $derived(Object.keys(customSkills).length);

  // ---------- Movement 3: the inline Skills Creator (capture your knowledge) ----------
  // The builder knows something about their community/safety/problem the agent
  // doesn't. Capture it here as a reusable skill — emitted as a SKILL.md into the
  // starter repo and carried in the build session. Deterministic template, no model.
  let authoredSkills = $state<DraftSkill[]>([]);
  let skName = $state(''); let skDesc = $state(''); let skSteps = $state(''); let skSource = $state('');
  function captureSkill() {
    const method = skSteps.split('\n').map((l) => l.trim()).filter(Boolean);
    if (!skName.trim() || !method.length) return;
    const s: DraftSkill = { name: skName.trim(), description: skDesc.trim() || skName.trim(), method, source: skSource.trim() || undefined };
    authoredSkills = [...authoredSkills.filter((x) => slugifySkill(x.name) !== slugifySkill(s.name)), s];
    addSkill(s);
    skName = ''; skDesc = ''; skSteps = ''; skSource = '';
  }
  function removeAuthored(name: string) {
    authoredSkills = authoredSkills.filter((x) => x.name !== name);
    const key = `skills/${slugifySkill(name)}.SKILL.md`;
    const { [key]: _removed, ...rest } = customSkills;
    customSkills = rest;
  }


  // Gate a reflection's proposals down to the ones that name a real, policy-screened
  // catalog tool (verified eligibility already applied to `items`). Shared by the live
  // paste flow and by reload-restore, so both surface the exact same set.
  function reflectionToProposals(reflection: SessionMentorReflection): Proposal[] {
    return reflection.proposals
      .map((p) => {
        const it = items.find((x) => x.name.toLowerCase() === p.name.toLowerCase());
        return it ? ({ action: p.action, name: it.name, why: p.why } as Proposal) : null;
      })
      .filter((p): p is Proposal => p !== null)
      .slice(0, 8);
  }

  // The one permitted structured-reflection step: read the JSON the builder brings back
  // from their OWN Goose run (NO model call here — Path A), reflect deterministically, and
  // surface each proposal that maps to a real, policy-screened catalog tool. Nothing is
  // applied without an explicit click (applyProposal).
  function applyAgentResponse() {
    aiError = ''; aiApplied = new Set();
    let parsed: unknown;
    try {
      const m = agentResponse.match(/\{[\s\S]*\}/);
      parsed = JSON.parse(m ? m[0] : agentResponse);
    } catch { aiError = t.refinePasteErr; aiReflected = false; return; }
    const reflection = reflectFromResponse(parsed);
    updateSession((s) => ({ ...s, mentorReflection: reflection }));
    aiProposals = reflectionToProposals(reflection);
    aiReflected = true;
  }
  function applyProposal(p: Proposal, i: number) {
    // Apply idempotently (fix carried over from main's review pass): 'add'/'remove'
    // on a blueprint piece set its removed-state directly — toggling could re-add a
    // piece the builder already removed, or strike out one they kept. Only
    // non-piece tools touch the extra set.
    const pieceFor = (name: string) => blueprint.find((b) => b.item.name === name);
    if (p.action === 'add') {
      const bp = pieceFor(p.name);
      if (bp) { const r = new Set(removed); r.delete(bp.capId); removed = r; }
      else { const n = new Set(extra); n.add(p.name); extra = n; }
    } else if (p.action === 'remove') {
      const bp = pieceFor(p.name);
      if (bp) { const r = new Set(removed); r.add(bp.capId); removed = r; }
      else { const n = new Set(extra); n.delete(p.name); extra = n; }
    }
    const a = new Set(aiApplied); a.add(i); aiApplied = a;
  }
</script>

<div class="studio" bind:this={root} dir={rtl ? 'rtl' : 'ltr'}>
  <StudioSteps step={view === 'steps' ? step : 1} labels={[t.st1, t.st2, t.st3]} digits={t.digits} label={t.progress} disabled={loading} onstep={(n) => show('steps', n)} />

  {#snippet question(head: string, body: string, yes: string)}
    <div class="ask" role="group" aria-labelledby="ask-head">
      <h3 id="ask-head" tabindex="-1">{head}</h3>
      <p>{body}</p>
      <div class="row">
        <button type="button" class="btn btn--secondary keep" onclick={answerKeep}>{t.keep}</button>
        <button type="button" class="btn btn--secondary yes" onclick={answerYes}>{yes}</button>
      </div>
    </div>
  {/snippet}

  {#snippet leftOut()}
    {#if plan?.leftOut.length}
      <div class="left-out">
        <strong><span aria-hidden="true">!</span> {leftHead}</strong>
        <ul>{#each plan.leftOut as l, i (i)}<li><bdi>{l.title}</bdi>: {leftWhy(l.status)}</li>{/each}</ul>
      </div>
    {/if}
  {/snippet}

  {#snippet lockedNote(list: Locked[])}
    {#if list.length}
      <div class="left-out locked">
        <strong><span aria-hidden="true">!</span> {t.lockedHead}</strong>
        <p>{t.lockedBody}</p>
        <ul>{#each list as l (l.url)}<li><bdi dir="ltr">{l.name}</bdi>: <a href={`${home}${l.recipe}`}>{t.lockedLink}</a></li>{/each}</ul>
      </div>
    {/if}
  {/snippet}

  {#snippet evidence(it: Item)}
    <p><strong>{t.licenseIs}</strong> {it.license} · {it.ecosystem}</p>
    {#if hasVerifiedReceipt(it)}
      <p class="receipt"><span class="receipt-check" aria-hidden="true">✓</span> {#if it.licenseUrl}<a href={it.licenseUrl} target="_blank" rel="noopener noreferrer">{t.bpReceipt} <code>{it.commit!.slice(0, 7)}</code></a>{:else}{t.bpReceipt} <code>{it.commit!.slice(0, 7)}</code>{/if}</p>
    {/if}
    {#if partnersOf(it.name, chem).length}<p><strong>{adv.worksWith}</strong> {partnersOf(it.name, chem).join(', ')}</p>{/if}
  {/snippet}

  {#if view === 'begin'}
    <h2 tabindex="-1">{t.beginHead}</h2>
    <div class="choices">
      <button type="button" class="choice" id="start-fresh" onclick={() => show('steps', started ? step : 1)}>
        <strong>{started ? t.keepHead : t.freshHead}</strong><span>{started ? projectName || problem || t.freshBody : t.freshBody}</span>
      </button>
      <button type="button" class="choice" id="handoff-head" onclick={() => { linked = null; show('plan'); }}><strong>{t.bringHead}</strong><span>{t.bringBody}</span></button>
    </div>
  {:else if view === 'plan'}
    <HandoffImport {lang} {linked} oncarry={takePlan} onedit={() => (ask = null)} onback={() => show(started ? 'steps' : 'begin')} />
    {#if ask?.kind === 'replace'}{@render question(t.replaceHead, t.replaceBody, t.replaceYes)}{/if}
  {:else if step === 1}
    <h2 tabindex="-1">{t.h1}</h2>
    {#if plan}
      <p class="from-plan"><strong>{t.fromPlan}</strong> {t.fromPlanBody}</p>
    {:else}
      <p class="hint">{t.tenq} <a href={`${home}/method/ten-questions/`}>{t.tenqLink}</a></p>
    {/if}
    <label class="field"><span>{t.problemQ}</span><textarea id="studio-problem" bind:value={problem} use:grow={problem} rows="3" placeholder={t.problemPh}></textarea></label>
    <label class="field"><span>{t.diffQ}</span><textarea id="studio-success" bind:value={success} use:grow={success} rows="2" placeholder={t.diffPh}></textarea></label>
    <fieldset class="field">
      <legend>{t.protocols}</legend>
      <div class="chips">{#each ALL_PROTOCOLS as p (p)}<button type="button" class="chip" class:on={protocols.has(p)} onclick={() => toggleProto(p)} aria-pressed={protocols.has(p)}>{NETWORK[p] ?? t.netGeneral}</button>{/each}</div>
    </fieldset>

    {#if mentorQuestions.length || reflection.constraints.length}
      <div class="mentor">
        {#if mentorQuestions.length}
          <h3>{m.heading}</h3>
          <p class="hint">{m.sub}</p>
          {#each mentorQuestions as q (q.id)}
            <fieldset class="field">
              <legend>{m.q[q.id].prompt}</legend>
              <div class="chips">
                {#each q.options as o (o.id)}
                  <button type="button" class="chip" class:on={mentorAnswers[q.id] === o.id} aria-pressed={mentorAnswers[q.id] === o.id} onclick={() => answerMentor(q.id, o.id)}>{m.q[q.id].opts[o.id]}</button>
                {/each}
                <button type="button" class="chip skip" onclick={() => answerMentor(q.id, '__skip')}>{m.skip}</button>
              </div>
            </fieldset>
          {/each}
        {/if}
        {#if reflection.constraints.length}
          <div class="reflect" role="status" aria-live="polite">
            <p><strong>{m.reflectHeading}</strong></p>
            <p>{m.reflectIntro}</p>
            <ul>{#each reflection.constraints as c (c)}<li>{m.c[c]}</li>{/each}</ul>
          </div>
        {/if}
      </div>
    {/if}

    <div class="folds">
      <!-- Open whenever a plan filled it in: these words go to the builder's AI too. -->
      <details open={!!plan}>
        <summary>{t.nameWhy}</summary>
        <div class="fold">
          <label class="field"><span>{t.name}</span><textarea id="studio-name" bind:value={projectName} use:grow={projectName} oninput={() => (projectName = projectName.replace(/\s*\n\s*/g, ' '))} rows="1" placeholder={t.namePh}></textarea></label>
          <label class="field"><span>{t.why}</span><textarea id="studio-goal" bind:value={goal} use:grow={goal} rows="2"></textarea></label>
        </div>
      </details>
      <details>
        <summary>{t.showExamples}</summary>
        <div class="fold chips">{#each EXAMPLES[lang] as ex (ex)}<button type="button" class="chip ex" onclick={() => (problem = ex)}>{ex}</button>{/each}</div>
      </details>
      <details><summary>{t.netHelp}</summary><p class="fold">{t.protoHelp}</p></details>
    </div>
    <div class="nav">
      {#if planImport}<button type="button" class="btn btn--text" onclick={() => show('begin')}>{t.back2}</button>{/if}
      <button type="button" class="btn btn--primary" onclick={() => show('steps', 2)} disabled={loading}>{loading ? t.loading : t.next1}</button>
    </div>
  {:else if loading}
    <h2 tabindex="-1">{step === 2 ? t.h2 : t.h3}</h2>
    <p class="hint" role="status">{t.loading}</p>
  {:else if step === 2}
    <h2 tabindex="-1">{t.h2}</h2>
    <p>{t.lead2}</p>
    {#if !problem.trim()}<p class="hint">{t.bpEmpty}</p>{/if}
    {@render leftOut()}
    {@render lockedNote(keptOut)}
    <ol class="pieces">
      {#each blueprint as p (p.capId)}
        <li class="piece" class:off={removed.has(p.capId)}>
          <div class="piece-head">
            <h3>{p.role}</h3>
            <button type="button" class="chip" onclick={() => togglePiece(p.capId)} aria-label={`${removed.has(p.capId) ? t.bpKeep : t.bpRemove}: ${p.item.name}`}>{removed.has(p.capId) ? t.bpKeep : t.bpRemove}</button>
          </div>
          <p class="piece-tool"><a class="tool-name" dir="ltr" href={p.item.url}>{p.item.name}</a> <span class="vbadge vbadge--{p.item.verification}">{verificationLabel(p.item.verification)}</span></p>
          <p class="hint">{p.why}</p>
          {#each advisoriesFor(p.item) as a (a)}<p class="advisory"><span aria-hidden="true">⚠</span> {a}</p>{/each}
          <details class="more-piece">
            <summary>{t.pieceMore}</summary>
            <div class="fold">
              <p><strong>{t.bpConnects}</strong> {p.connects}</p>
              {@render evidence(p.item)}
              {#if p.alts.length}
                <p><strong>{t.instead}</strong></p>
                <ul class="swaps">
                  {#each p.alts as alt (alt.name)}
                    <li><button type="button" class="btn btn--text" onclick={() => swapPiece(p.capId, alt.name)}><bdi dir="ltr">{alt.name}</bdi></button> <span class="hint">{alt.ecosystem} · {alt.license}</span> <span class="vbadge vbadge--{alt.verification}">{verificationLabel(alt.verification)}</span></li>
                  {/each}
                </ul>
              {/if}
            </div>
          </details>
        </li>
      {/each}
      {#each extraItems as it (it.name)}
        <li class="piece">
          <div class="piece-head">
            <h3>{seededTool === it.name ? t.bpSeeded : t.bpAddedByYou}</h3>
            <button type="button" class="chip" onclick={() => toggleTool(it.name)} aria-label={`${t.bpRemove}: ${it.name}`}>{t.bpRemove}</button>
          </div>
          <p class="piece-tool"><a class="tool-name" dir="ltr" href={it.url}>{it.name}</a> <span class="vbadge vbadge--{it.verification}">{verificationLabel(it.verification)}</span></p>
          <p class="hint" dir="auto">{it.desc}</p>
          {#each advisoriesFor(it) as a (a)}<p class="advisory"><span aria-hidden="true">⚠</span> {a}</p>{/each}
          <details class="more-piece"><summary>{t.pieceMore}</summary><div class="fold">{@render evidence(it)}</div></details>
        </li>
      {/each}
    </ol>
    {#if chem.conflicts.length}
      <div class="conflict" role="alert">
        <strong><span aria-hidden="true">⚠</span> {adv.conflict}</strong>
        <ul>{#each chem.conflicts as c (c.a + c.b)}<li>{c.a} · {c.b}</li>{/each}</ul>
      </div>
    {/if}
    <!-- The in-browser policy re-check. Silent when /policy.json did not load: no
         claim either way, and CI stays the authority. -->
    {#if policyClean}
      <p class="clean"><span aria-hidden="true">✓</span> {t.policyClean}</p>
    {:else if policyMatches.length}
      <div class="conflict" role="alert">
        <strong><span aria-hidden="true">⚠</span> {t.policyHit}</strong>
        <ul>{#each policyMatches as m (m.name + m.org)}<li>{m.name} → {m.org}</li>{/each}</ul>
      </div>
    {/if}

    <details class="all-fits">
      <summary>{t.allFits}</summary>
      <p class="fold">{#each [...blueprint.filter((p) => !removed.has(p.capId)).map((p) => ({ item: p.item, role: p.role })), ...extraItems.map((item) => ({ item, role: t.bpAddedByYou }))] as p, i (p.item.name)}{i > 0 ? (rtl ? ' ← ' : ' → ') : ''}<span><a href={p.item.url}><bdi>{p.item.name}</bdi></a> ({p.role.toLowerCase()})</span>{/each}</p>
    </details>

    <div class="folds">
      <h3>{t.addMore}</h3>
      <details class="skill-capture">
        <summary>{t.teach}{authoredSkills.length ? ` · ${authoredSkills.length.toLocaleString(lang)}` : ''}</summary>
        <div class="fold">
          <p>{t.skCaptureSub}</p>
          <label class="field"><span>{t.skName}</span><input bind:value={skName} placeholder="tenant-intake" /></label>
          <label class="field"><span>{t.skDesc}</span><input bind:value={skDesc} placeholder={t.skDescPh} /></label>
          <label class="field"><span>{t.skSteps}</span><textarea bind:value={skSteps} use:grow={skSteps} rows="4" placeholder={t.skStepsPh}></textarea></label>
          <label class="field"><span>{t.skSource}</span><input bind:value={skSource} placeholder={t.skSourcePh} /></label>
          <div><button type="button" class="btn btn--secondary run" onclick={captureSkill} disabled={!skName.trim() || !skSteps.trim()}>{t.skCaptureBtn}</button></div>
          {#if authoredSkills.length}
            <ul class="cards">
              {#each authoredSkills as s (s.name)}
                <li class="skillcard">
                  <div class="piece-head"><span class="mono">{slugifySkill(s.name)}.SKILL.md</span> <button type="button" class="chip" onclick={() => removeAuthored(s.name)}>{t.skillRemove}</button></div>
                  <p>{s.description}</p>
                </li>
              {/each}
            </ul>
          {/if}
        </div>
      </details>
      <details class="skillsbox">
        <summary>{t.ready}{skillCount ? ` · ${skillCount.toLocaleString(lang)} ${t.skillsIncluded}` : ''}</summary>
        <div class="fold">
          <ul class="cards">
            {#each STARTER_SKILLS as s (s.name)}
              {@const key = `skills/${slugifySkill(s.name)}.SKILL.md`}
              <li class="skillcard">
                <div class="piece-head"><span class="mono">{s.name}.SKILL.md</span>
                  {#if customSkills[key]}<span class="applied">{t.skillAdded}</span>{:else}<button type="button" class="chip" onclick={() => addSkill(s)}>{t.skillAdd}</button>{/if}
                </div>
                <p>{s.description}</p>
              </li>
            {/each}
          </ul>
          <p><a href={`${home}/guides/knowledge-to-skills/`}>{t.skillsHint}</a></p>
        </div>
      </details>
      <details class="advanced">
        <summary>{t.searchAll}</summary>
        <div class="fold">
          <label class="field"><span>{t.add}</span><input bind:value={addQuery} placeholder={t.searchCatalogPh} /></label>
          {#if addResults.length}<ul class="cards">{#each addResults as it (it.name)}<li class="pick"><label><input type="checkbox" checked={chosen.has(it.name)} onchange={() => toggleTool(it.name)} /><span class="pick-name">{it.name}{primaryNames.has(it.name) ? ' ★' : ''}</span><span class="hint">{it.ecosystem} · {it.license} <span class="vbadge vbadge--{it.verification}">{verificationLabel(it.verification)}</span></span></label></li>{/each}</ul>{/if}
          {@render lockedNote(lockedResults)}
          <p class="hint"><strong>{chosen.size.toLocaleString(lang)}</strong> {t.selected}.</p>
        </div>
      </details>
      <details class="refine">
        <summary>{t.bringBack}</summary>
        <div class="fold">
          <p>{t.refineIntro}</p>
          <label class="field"><span>{t.refinePasteLabel}</span><textarea bind:value={agentResponse} rows="5" placeholder={t.refinePastePh}></textarea></label>
          <div><button type="button" class="btn btn--secondary run" onclick={applyAgentResponse} disabled={!agentResponse.trim()}>{t.refineApplyResponse}</button></div>
          {#if aiError}<p class="err">{aiError}</p>{/if}
          {#if aiReflected}
            {#if aiProposals.length === 0}
              <p class="hint">{t.refineNone}</p>
            {:else}
              <ul class="cards proposals">
                {#each aiProposals as p, i (i)}
                  {@const it = items.find((x) => x.name === p.name)}
                  <li class="proposal">
                    <div class="piece-head">
                      <span class="prop-name">{p.action === 'add' ? '+ ' : '– '}{p.name}{#if it} <span class="vbadge vbadge--{it.verification}">{verificationLabel(it.verification)}</span> <span class="hint">{it.license}</span>{/if}</span>
                      {#if aiApplied.has(i)}<span class="applied">{t.refineApplied}</span>{:else}<button type="button" class="chip apply" onclick={() => applyProposal(p, i)}>{t.refineApply}</button>{/if}
                    </div>
                    <p><strong>{t.refineWhy}</strong> {p.why}</p>
                  </li>
                {/each}
              </ul>
            {/if}
          {/if}
        </div>
      </details>
    </div>
    <div class="nav">
      <button type="button" class="btn btn--text" onclick={() => show('steps', 1)}>{t.back2}</button>
      <button type="button" class="btn btn--primary" onclick={() => show('steps', 3)} disabled={chosen.size === 0}>{t.next2}</button>
    </div>
  {:else}
    <h2 tabindex="-1">{t.h3}</h2>
    <p>{t.lead3}</p>
    {@render leftOut()}
    {@render lockedNote(keptOut)}
    <!-- A policy match PAUSES every way out: no zip, GitHub, Goose, copying or
         reading the files, until the stack is clean again. -->
    {#if policyMatches.length}
      <div class="conflict" role="alert">
        <strong><span aria-hidden="true">⚠</span> {t.policyHit}</strong>
        <p>{t.policyHitDetail}</p>
        <ul>{#each policyMatches as m (m.name + m.org)}<li>{m.name} → {m.org}</li>{/each}</ul>
      </div>
    {:else}
      <div class="choices ways" role="group" aria-label={t.waysLabel}>
        {#each WAYS as w (w)}
          <button type="button" class="choice way" data-way={w} aria-pressed={handoff === w} onclick={() => (handoff = w)}><strong>{t[`${w === 'github' ? 'gh' : w}Name`]}</strong><span>{t[`${w === 'github' ? 'gh' : w}Brief`]}</span></button>
        {/each}
      </div>

      {#snippet copyPrompt()}
        <button type="button" class="btn btn--secondary copy-prompt" onclick={() => copy('prompt', agentPrompt)}>{copied === 'prompt' ? t.copied : t.copyPrompt}</button>
      {/snippet}
      {#if handoff === 'zip'}
        <div class="row"><button type="button" class="btn btn--primary" onclick={downloadZip}>{t.dlzip}</button>{@render copyPrompt()}</div>
        <p class="hint">{t.zipDesc}</p>
      {:else if handoff === 'github'}
        {#if ghConfigured === null}<p class="hint">{t.ghChecking}</p><div class="row">{@render copyPrompt()}</div>
        {:else if !ghConfigured}
          <p>{t.ghNotReady} <a href={`${home}/guides/connect-github/`}>{t.ghGuide}</a></p>
          <div class="row"><button type="button" class="btn btn--primary" onclick={downloadZip}>{t.dlzip}</button>{@render copyPrompt()}</div>
        {:else if ghResult.startsWith('created:')}
          <p role="status">{t.ghSuccess} <a href={ghResult.slice(8)}>{ghResult.slice(8)}</a></p>
          <div class="row">{@render copyPrompt()}</div>
        {:else}
          <div class="row">
            {#if ghConnected}<button type="button" class="btn btn--primary" onclick={ghCreate} disabled={ghBusy}>{ghBusy ? '…' : ghSaveLabel(slug)}</button>
            {:else}<button type="button" class="btn btn--primary" onclick={ghConnect}>{t.ghConnectBtn}</button>{/if}
            {@render copyPrompt()}
          </div>
          <p class="hint"><a href={`${home}/guides/connect-github/`}>{t.ghGuide}</a></p>
        {/if}
        {#if ghResult.startsWith('error:')}<p class="err" role="alert">{ghResult.slice(6)}</p>{/if}
      {:else}
        <!-- Explained before it opens: what Goose receives, and that it asks first. -->
        <p>{t.gooseExplainIntro}</p>
        <ul class="goose-explain">
          <li>{t.gooseExplainPrompt}</li>
          {#if authoredSkills.length}<li>{t.gooseExplainSkills}</li>{/if}
          {#each gooseExplain.extensions as x (x.name)}<li><strong>{x.name}</strong> — {x.why}</li>{/each}
          <li>{t.gooseExplainConsent}</li>
        </ul>
        {#snippet command()}
          <button type="button" class="btn btn--secondary" onclick={() => copy('cmd', `goose run --recipe ${slug}.goose-recipe.yaml`)}>{copied === 'cmd' ? '✓' : t.gooseCopy}</button>
        {/snippet}
        {#if gooseLink.withinBudget}
          <div class="row">
            <a class="btn btn--primary" href={gooseLink.url}>{t.gooseOpen}</a>
            <button type="button" class="btn btn--secondary" onclick={() => copy('link', gooseLink.url)}>{copied === 'link' ? '✓' : t.gooseCopyLink}</button>
            {@render copyPrompt()}
          </div>
          <details>
            <summary>{t.gooseFallback}</summary>
            <div class="fold">
              <div class="row"><button type="button" class="btn btn--secondary" onclick={() => blobDownload(`${slug}.goose-recipe.yaml`, gooseRecipe, 'text/yaml')}>{t.gooseDl}</button>{@render command()}</div>
              <pre dir="ltr"><code>goose run --recipe {slug}.goose-recipe.yaml</code></pre>
            </div>
          </details>
        {:else}
          <p>{t.gooseTooBig}</p>
          <div class="row"><button type="button" class="btn btn--primary" onclick={() => blobDownload(`${slug}.goose-recipe.yaml`, gooseRecipe, 'text/yaml')}>{t.gooseDl}</button>{@render command()}{@render copyPrompt()}</div>
          <pre dir="ltr"><code>goose run --recipe {slug}.goose-recipe.yaml</code></pre>
        {/if}
        <p class="hint">{t.gooseDesc} <a href={`${home}/guides/get-started-with-goose/`}>{t.runLocal}</a></p>
      {/if}

      <details class="inside">
        <summary>{t.inside}</summary>
        <div class="fold">
          <p>{t.artifactsIntro}</p>
          {#snippet artifact(title: string, key: string, text: string)}
            <details><summary>{title}</summary><div class="fold"><div><button type="button" class="btn btn--secondary" onclick={() => copy(key, text)}>{copied === key ? t.copied : t.copyKey}</button></div><pre dir="auto"><code>{text}</code></pre></div></details>
          {/snippet}
          {@render artifact(t.artConstitution, 'c', constitution)}
          {@render artifact(t.artSpec, 's', spec)}
          {@render artifact(t.artPkg, 'pkg', packageJson)}
        </div>
      </details>
      <p class="hint"><a href={`${home}/guides/knowledge-to-skills/`}>{t.skillsHint}</a></p>
    {/if}
    <div class="nav"><button type="button" class="btn btn--text" onclick={() => show('steps', 2)}>{t.back2}</button></div>
  {/if}

  {#if view === 'steps' && (started || step > 1)}
    {#if ask?.kind === 'over'}{@render question(t.overHead, t.overBody, t.overYes)}
    {:else}<div><button type="button" class="btn btn--text start-over" onclick={() => askFirst({ kind: 'over' })}>{t.startOver}</button></div>{/if}
  {/if}
</div>

<style>
  .row, .chips { display: flex; flex-wrap: wrap; gap: var(--space-xs); }
  .hint { color: var(--ink-soft); font-size: var(--step--1); }
  .mono { font-family: var(--font-mono); font-size: var(--step--1); font-weight: var(--weight-bold); overflow-wrap: anywhere; }
  .err { color: var(--danger-text); }
  .clean, .applied { color: var(--ok-text); font-weight: var(--weight-bold); }
  .fold { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--space-sm); padding-block: var(--space-2xs) var(--space-sm); }
  .fold.chips { display: flex; }

  /* The first choice, and the three ways out. */
  .choices { display: grid; gap: var(--space-sm); }
  @media (min-width: 40rem) { .choices { grid-template-columns: repeat(auto-fit, minmax(0, 1fr)); grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); grid-template-columns: none; } }
  .choice {
    display: grid; align-content: start; gap: var(--space-2xs); padding: var(--space-sm) var(--space-md); text-align: start; cursor: pointer;
    background: var(--surface); border: 1px solid var(--control-edge); border-radius: var(--radius-lg); color: var(--ink-soft); font: inherit; line-height: 1.5; overflow-wrap: anywhere;
  }
  .choice strong { font-family: var(--font-display); font-size: var(--step-1); line-height: 1.25; color: var(--ink); }
  .choice span { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 4; line-clamp: 4; overflow: hidden; }
  .choice:hover { border-color: var(--structure); }
  .way[aria-pressed='true'] { border-color: var(--structure); box-shadow: inset 0 0 0 1px var(--structure); background: color-mix(in srgb, var(--structure) 10%, var(--surface)); }

  .field { display: grid; gap: var(--space-2xs); border: 0; margin: 0; padding: 0; min-inline-size: 0; }
  .field > span, legend { font-weight: var(--weight-bold); color: var(--ink); padding: 0; }
  legend { margin-block-end: var(--space-2xs); }
  input:not([type='checkbox']), textarea { inline-size: 100%; min-block-size: 2.75rem; padding: 0.6rem 0.75rem; border: 1px solid var(--control-edge); border-radius: var(--radius); background: var(--surface); color: var(--ink); font: inherit; font-size: max(16px, 1rem); line-height: 1.5; }
  .chip { min-block-size: 2.75rem; padding: var(--space-3xs) var(--space-sm); border: 1px solid var(--control-edge); border-radius: var(--radius-pill); background: var(--surface); color: var(--ink); font: inherit; font-size: var(--step--1); cursor: pointer; }
  .chip.on { border-color: var(--structure); box-shadow: inset 0 0 0 1px var(--structure); background: color-mix(in srgb, var(--structure) 12%, var(--surface)); font-weight: var(--weight-bold); }
  .chip.ex { text-align: start; border-radius: var(--radius); }
  .chip.skip { color: var(--ink-soft); }

  .from-plan, .mentor, .reflect { padding: var(--space-sm) var(--space-md); border-radius: var(--radius); background: color-mix(in srgb, var(--structure) 10%, var(--surface)); }
  .mentor { display: grid; gap: var(--space-sm); background: var(--surface); border: 1px solid var(--edge); }
  .reflect { display: grid; gap: var(--space-2xs); }
  .reflect ul { padding-inline-start: 1.2em; }

  /* Left behind, or needing care. The words carry the meaning; the edge only repeats it. */
  .left-out, .conflict, .ask { display: grid; gap: var(--space-2xs); padding: var(--space-sm) var(--space-md); border: 1px solid var(--edge); border-inline-start: 4px solid var(--warn-edge); border-radius: var(--radius); background: var(--surface); overflow-wrap: anywhere; }
  .left-out > strong { color: var(--warn-text); }
  .conflict { border-inline-start-color: var(--danger-edge); background: var(--verdict-danger-bg); }
  .left-out ul, .conflict ul, .goose-explain { padding-inline-start: 1.2em; }
  .advisory { padding: var(--space-3xs) var(--space-xs); border-inline-start: 3px solid var(--warn-edge); background: var(--verdict-warn-bg); font-size: var(--step--1); }

  .pieces, .cards, .swaps { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--space-xs); list-style: none; padding: 0; }
  .piece, .skillcard, .proposal, .pick { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--space-2xs); padding: var(--space-sm) var(--space-md); background: var(--surface); border: 1px solid var(--edge); border-radius: var(--radius); }
  .piece { padding-block-end: 0; }
  .piece.off { border-style: dashed; background: none; }
  .piece.off .tool-name { text-decoration: line-through; }
  .piece-head { display: flex; justify-content: space-between; align-items: start; gap: var(--space-xs); }
  .piece-head .chip { flex: none; }
  .tool-name { display: inline-block; }
  .tool-name, .prop-name { font-weight: var(--weight-bold); overflow-wrap: anywhere; }
  .swaps li { display: flex; flex-wrap: wrap; align-items: center; gap: 0 var(--space-2xs); }
  .vbadge { font-family: var(--font-mono); font-size: 0.75rem; font-weight: var(--weight-bold); padding: 0.05rem 0.4rem; border-radius: var(--radius-pill); border: 1px solid var(--edge); border-inline-start-width: 3px; white-space: nowrap; }
  .vbadge--verified { border-inline-start-color: var(--ok-edge); }
  .vbadge--under_review { border-inline-start-color: var(--warn-edge); }
  .vbadge--blocked { border-inline-start-color: var(--danger-edge); }
  .receipt { font-size: var(--step--1); }
  .receipt-check { color: var(--ok-text); }
  .pick label { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0 var(--space-xs); align-items: center; min-block-size: 2.75rem; cursor: pointer; }
  .pick input { inline-size: 1.25rem; block-size: 1.25rem; }
  .pick .hint { grid-column: 2; }
  .pick-name { font-weight: var(--weight-bold); overflow-wrap: anywhere; }
  pre { max-block-size: 22rem; overflow: auto; margin: 0; padding: var(--space-xs); border: 1px solid var(--edge); border-radius: var(--radius); background: var(--surface-2); font-size: var(--step--1); }
</style>
