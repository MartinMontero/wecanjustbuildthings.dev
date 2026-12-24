<script lang="ts">
  /**
   * Admin console island (/console/). Two responsibilities:
   *
   * 1. SIGN IN — Sign in with Bluesky, then elevate. The platform never holds
   *    an admin's credentials:
   *      - Step 1: the ordinary site sign-in (AT-Proto OAuth via
   *        /api/auth/bluesky/start, returning to /console/). Skipped when the
   *        browser already holds a site session.
   *      - Step 2: elevate that session (/api/admin/elevate/bluesky); the server
   *        checks the session's proven DID against the allowlist and, for a
   *        member, opens a separate short-lived admin session.
   *
   * 2. PANEL — once approved, the console routes on the server-returned role:
   *      - superadmin → the admin-management panel: list the effective admin set
   *        (file-governed principals, immutable here + runtime roster), and
   *        add/remove RUNTIME admins via /api/admin/admins* (every mutation
   *        CSRF-checked and audit-logged server-side). File principals are shown
   *        read-only — they are changed only through repository PRs.
   *      - admin → a signed-in home (no management tools for this role).
   *
   * The server decides everything (allowlist, role, sessions, CSRF); this island
   * only starts sign-in, renders state, and calls same-origin APIs. Role is
   * re-derived server-side on every request, so this UI is a convenience, never
   * the authority.
   */
  import { onMount } from 'svelte';

  type Role = 'superadmin' | 'admin';
  type Who = { identity: string; method: 'bluesky'; role: Role; csrf?: string };
  type AdminRow = {
    provider: 'bluesky';
    subject: string;
    role: Role;
    source: 'file' | 'roster';
    immutable?: boolean;
    added_by?: string;
    added_at?: number;
    note?: string;
  };

  let checking = $state(true);
  let who = $state<Who | null>(null);
  let error = $state('');
  let notice = $state('');
  let busy = $state<'' | 'signin' | 'bluesky' | 'logout'>('');
  // Step-1 state: is Bluesky sign-in provisioned, and does this browser already
  // hold an ordinary site session to elevate?
  let bskyConfigured = $state(false);
  let siteSignedIn = $state(false);
  let siteName = $state<string | null>(null);
  let handleInput = $state('');

  // ---- management panel state (superadmin only) ----
  let admins = $state<AdminRow[] | null>(null);
  let panelLoaded = $state(false);
  let panelBusy = $state(''); // '' | 'load' | 'add' | `rm:<provider>:<subject>`
  let panelError = $state('');
  let addSubject = $state('');
  let addNote = $state('');

  onMount(async () => {
    // Surface the result of the Bluesky OAuth round-trip, then strip the flag.
    const params = new URLSearchParams(location.search);
    const flag = params.get('bsky');
    if (flag === 'error') error = 'Bluesky sign-in didn’t finish — please try again.';
    if (flag) {
      params.delete('bsky'); params.delete('reason');
      const qs = params.toString();
      history.replaceState(null, '', location.pathname + (qs ? `?${qs}` : '') + location.hash);
    }
    const getJson = (url: string) =>
      fetch(url, { headers: { accept: 'application/json' } }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
    const [adminWho, site, status] = await Promise.all([
      getJson('/api/admin/whoami'),
      getJson('/api/auth/session'),
      getJson('/api/auth/bluesky/status'),
    ]);
    if (adminWho) who = adminWho as Who;
    siteSignedIn = Boolean(site?.authenticated);
    siteName = site?.user?.displayName ?? null;
    bskyConfigured = Boolean(status?.configured);
    checking = false;
  });

  // Load the management panel the moment a superadmin session is present (via
  // elevation or a page reload). The guard flag makes it fire exactly once per
  // session; logout() resets it.
  $effect(() => {
    if (who?.role === 'superadmin' && !panelLoaded) {
      panelLoaded = true;
      void loadAdmins();
    }
  });

  /** Step 1: full-page hand-off to the ordinary Bluesky sign-in, returning here.
   *  The Worker re-validates the handle and the return path. */
  function signInWithBluesky() {
    error = ''; notice = '';
    const handle = handleInput.trim();
    if (!handle) { error = 'Enter your Bluesky handle first.'; return; }
    busy = 'signin';
    location.href = `/api/auth/bluesky/start?handle=${encodeURIComponent(handle)}&redirect=${encodeURIComponent('/console/')}`;
  }

  async function elevateBluesky() {
    error = ''; notice = '';
    busy = 'bluesky';
    try {
      const res = await fetch('/api/admin/elevate/bluesky', { method: 'POST', headers: { accept: 'application/json' } });
      if (res.ok) {
        who = (await res.json()) as Who;
      } else if (res.status === 401) {
        error = 'Elevation was refused. Sign in with Bluesky first, then elevate. Only allowlisted admin accounts are accepted.';
      } else {
        error = 'Elevation didn’t complete — please try again.';
      }
    } catch {
      error = 'Elevation didn’t complete — please try again.';
    } finally {
      busy = '';
    }
  }

  async function logout() {
    error = '';
    busy = 'logout';
    try {
      await fetch('/api/admin/logout', {
        method: 'POST',
        headers: who?.csrf ? { 'x-admin-csrf': who.csrf } : {},
      });
    } catch { /* clear the UI regardless */ }
    who = null;
    // Drop all panel state so a different admin signing in next never sees the
    // previous session's roster view.
    admins = null; panelLoaded = false; panelError = ''; addSubject = ''; addNote = '';
    busy = '';
  }

  // ---- management panel API (superadmin only; all same-origin) ----

  /** Turn a non-OK management response into a human message, preferring a
   *  status-specific line and falling back to the given default. */
  async function panelMessage(res: Response, fallback: string): Promise<string> {
    let serverErr = '';
    try {
      const j = (await res.json()) as { error?: unknown };
      if (typeof j.error === 'string') serverErr = j.error;
    } catch { /* non-JSON body */ }
    switch (res.status) {
      case 400: return 'That isn’t a valid DID (did:plc:… or did:web:…).';
      case 403: return serverErr.includes('cross-site')
        ? 'Request blocked (cross-site).'
        : 'That identity is file-governed — change it through a repository PR, not here.';
      case 404: return 'That admin isn’t on the runtime roster.';
      case 409: return serverErr.includes('file-resident')
        ? 'That identity is a file-governed admin — manage it through a repository PR, not here.'
        : 'They’re already an admin.';
      case 429: return 'Too many requests — wait a moment and try again.';
      case 503: return 'Admin storage is temporarily unavailable. Try again shortly.';
      default: return fallback;
    }
  }

  /** Shared mutation-header builder — JSON + the session CSRF token. */
  function mutationHeaders(): Record<string, string> {
    return { 'content-type': 'application/json', ...(who?.csrf ? { 'x-admin-csrf': who.csrf } : {}) };
  }

  async function loadAdmins() {
    panelError = ''; panelBusy = 'load';
    try {
      const res = await fetch('/api/admin/admins', { headers: { accept: 'application/json' } });
      if (res.status === 401) { who = null; return; }
      if (!res.ok) { admins = null; panelError = await panelMessage(res, 'Couldn’t load the admin list.'); return; }
      admins = ((await res.json()) as { admins: AdminRow[] }).admins;
    } catch {
      panelError = 'Couldn’t load the admin list.';
    } finally {
      panelBusy = '';
    }
  }

  async function addAdmin() {
    panelError = '';
    const subject = addSubject.trim();
    if (!subject) { panelError = 'Enter an identifier to add.'; return; }
    panelBusy = 'add';
    try {
      const res = await fetch('/api/admin/admins/add', {
        method: 'POST',
        headers: mutationHeaders(),
        body: JSON.stringify({ provider: 'bluesky', subject, note: addNote.trim() || undefined }),
      });
      if (res.status === 401) { who = null; return; }
      if (res.ok) { addSubject = ''; addNote = ''; await loadAdmins(); return; }
      panelError = await panelMessage(res, 'Couldn’t add that admin.');
    } catch {
      panelError = 'Couldn’t add that admin.';
    } finally {
      panelBusy = '';
    }
  }

  async function removeAdmin(provider: 'bluesky', subject: string) {
    if (!confirm(`Remove this admin?\n\n${subject}`)) return;
    panelError = ''; panelBusy = `rm:${provider}:${subject}`;
    try {
      const res = await fetch('/api/admin/admins/remove', {
        method: 'POST',
        headers: mutationHeaders(),
        body: JSON.stringify({ provider, subject }),
      });
      if (res.status === 401) { who = null; return; }
      if (res.ok) { await loadAdmins(); return; }
      panelError = await panelMessage(res, 'Couldn’t remove that admin.');
    } catch {
      panelError = 'Couldn’t remove that admin.';
    } finally {
      panelBusy = '';
    }
  }

  const shortId = (s: string) => (s.length > 20 ? `${s.slice(0, 10)}…${s.slice(-6)}` : s);
</script>

<div class="console">
  {#if checking}
    <p class="muted" role="status">Checking session…</p>
  {:else if who}
    <div class="card">
      <h2>Signed in</h2>
      <p><span class="muted">Identity</span> <code title={who.identity}>{shortId(who.identity)}</code></p>
      <p>
        <span class="muted">Method</span> <code>{who.method}</code>
        · <span class="muted">Role</span> <code>{who.role}</code>
      </p>
      <p class="muted small">Sessions expire after 15 minutes idle and 8 hours absolute.</p>
      <button class="btn" onclick={logout} disabled={busy === 'logout'}>Sign out</button>
    </div>

    {#if who.role === 'superadmin'}
      <div class="card">
        <h2>Admins</h2>
        <p class="muted small">
          File-governed admins are set through repository PRs and are read-only here.
          Runtime admins can be added or removed below — every change is audit-logged.
        </p>

        {#if panelBusy === 'load' && !admins}
          <p class="muted" role="status">Loading the admin list…</p>
        {:else if admins}
          {#if admins.length === 0}
            <p class="muted small">No admins found.</p>
          {:else}
            <ul class="admins">
              {#each admins as a (a.provider + ':' + a.subject)}
                <li>
                  <div class="who-line">
                    <code title={a.subject}>{shortId(a.subject)}</code>
                    <span class="tag">{a.provider}</span>
                    <span class="tag {a.role === 'superadmin' ? 'tag-super' : ''}">{a.role}</span>
                    {#if a.source === 'file'}
                      <span class="tag muted">file · read-only</span>
                    {/if}
                  </div>
                  {#if a.note}<div class="muted small note">{a.note}</div>{/if}
                  {#if a.source === 'roster'}
                    <button
                      class="btn small-btn"
                      onclick={() => removeAdmin(a.provider, a.subject)}
                      disabled={panelBusy !== ''}
                    >
                      {panelBusy === `rm:${a.provider}:${a.subject}` ? 'Removing…' : 'Remove'}
                    </button>
                  {/if}
                </li>
              {/each}
            </ul>
          {/if}
          <button class="btn small-btn" onclick={loadAdmins} disabled={panelBusy !== ''}>Refresh</button>
        {/if}

        <div class="add">
          <h3>Add a runtime admin</h3>
          <div class="row">
            <label class="sr-only" for="add-subject">Bluesky DID</label>
            <input
              id="add-subject"
              type="text"
              bind:value={addSubject}
              placeholder="did:plc:… / did:web:…"
              autocapitalize="none"
              autocomplete="off"
              spellcheck="false"
              disabled={panelBusy !== ''}
            />
          </div>
          <label class="sr-only" for="add-note">Note</label>
          <input
            id="add-note"
            type="text"
            bind:value={addNote}
            placeholder="Note (optional) — who is this?"
            autocomplete="off"
            disabled={panelBusy !== ''}
          />
          <button class="btn" onclick={addAdmin} disabled={panelBusy !== ''}>
            {panelBusy === 'add' ? 'Adding…' : 'Add admin'}
          </button>
        </div>

        {#if panelError}<p class="error" role="alert">{panelError}</p>{/if}
      </div>
    {:else}
      <div class="card">
        <p class="muted small">
          You’re signed in as an admin. No admin tools are available to your role yet.
        </p>
      </div>
    {/if}
  {:else}
    <div class="card">
      <h2>Sign in with Bluesky</h2>
      {#if siteSignedIn}
        <p class="muted small">
          Step 1 done: you’re signed in to the site{siteName ? ` as ${siteName}` : ''}.
        </p>
      {:else if bskyConfigured}
        <p class="muted small">Step 1: sign in with your Bluesky account. You’ll authorize on your own server, then come back here.</p>
        <form class="row" onsubmit={(e) => { e.preventDefault(); signInWithBluesky(); }}>
          <label class="sr-only" for="bsky-handle">Bluesky handle</label>
          <input
            id="bsky-handle"
            type="text"
            bind:value={handleInput}
            placeholder="you.bsky.social"
            inputmode="url"
            autocapitalize="none"
            autocomplete="off"
            spellcheck="false"
            disabled={busy !== ''}
          />
          <button class="btn" type="submit" disabled={busy !== ''}>
            {busy === 'signin' ? 'Redirecting…' : 'Continue'}
          </button>
        </form>
      {:else}
        <p class="muted small">Bluesky sign-in isn’t configured on this deployment.</p>
      {/if}
      <p class="muted small">Step 2: elevate your site session into an admin session.</p>
      <button class="btn" onclick={elevateBluesky} disabled={busy !== '' || !siteSignedIn}>
        {busy === 'bluesky' ? 'Elevating…' : 'Elevate to admin'}
      </button>
    </div>
  {/if}
  {#if notice}<p class="notice" role="status">{notice}</p>{/if}
  {#if error}<p class="error" role="alert">{error}</p>{/if}
</div>

<style>
  .console { display: grid; gap: 1rem; max-width: 34rem; }
  .card { border: 1px solid var(--edge); border-radius: var(--radius); padding: 1rem; display: grid; gap: 0.6rem; background: var(--surface); }
  .card h2 { margin: 0; font-size: 1.05rem; }
  .card h3 { margin: 0.2rem 0 0; font-size: 0.95rem; }
  .btn {
    font: inherit; cursor: pointer; padding: 0.5rem 0.9rem; border-radius: 0.4rem;
    border: 1px solid var(--control-edge); background: transparent; color: inherit; min-height: 2.75rem;
  }
  .btn:disabled { opacity: 0.6; cursor: default; }
  .small-btn { min-height: 2.25rem; padding: 0.35rem 0.7rem; font-size: 0.9rem; justify-self: start; }
  .row { display: flex; gap: 0.5rem; }
  .row input {
    flex: 1; min-width: 0; font: inherit; font-size: max(16px, 1rem);
    padding: 0.5rem 0.6rem; border-radius: 0.4rem; border: 1px solid var(--control-edge);
    background: transparent; color: inherit;
  }
  .add { display: grid; gap: 0.5rem; border-top: 1px solid var(--edge); padding-top: 0.75rem; margin-top: 0.25rem; }
  .add input {
    font: inherit; font-size: max(16px, 1rem); padding: 0.5rem 0.6rem;
    border-radius: 0.4rem; border: 1px solid var(--control-edge); background: transparent; color: inherit;
  }
  .admins { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.6rem; }
  .admins li {
    display: grid; gap: 0.3rem; padding: 0.5rem 0.6rem;
    border: 1px solid var(--edge); border-radius: 0.4rem;
  }
  .who-line { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; }
  .tag {
    font-size: 0.72rem; text-transform: uppercase; letter-spacing: 0.02em;
    padding: 0.1rem 0.4rem; border-radius: 0.3rem; border: 1px solid var(--edge-strong); color: var(--ink-soft);
  }
  .tag-super { color: var(--ink); border-color: var(--control-edge); }
  .note { margin: 0; }
  .muted { color: var(--ink-soft); }
  .small { font-size: 0.85rem; }
  .error { color: var(--danger-text); margin: 0; }
  .notice { color: var(--ink-soft); margin: 0; }
  code { word-break: break-all; }
  .sr-only {
    position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px;
    overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0;
  }
  /* Light/dark handled by the token layer (M6/D10) — no per-component media queries. */
</style>
