import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  defaultSession,
  migrate,
  updateSession,
  loadSession,
  saveSession,
  clearSession,
  hasSession,
  subscribeSession,
  toggleExtraTool,
  restorableProtocols,
  isStarted,
  STUDIO_PROTOCOLS,
} from './build-session.ts';

test('defaultSession has the expected shape', () => {
  const s = defaultSession();
  assert.equal(s.v, 1);
  assert.equal(s.movement, 1);
  assert.deepEqual(s.intent.protocols, []);
  assert.deepEqual(s.intent.answers, {});
  assert.equal(s.converged, null);
  assert.deepEqual(s.adjustments, { swaps: {}, removed: [], extra: [] });
  assert.deepEqual(s.stack, []);
  assert.deepEqual(s.skills, []);
  assert.equal(s.seededTool, null);
  assert.equal(s.handoff, 'zip');
});

test('migrate fills missing keys and preserves provided ones', () => {
  const m = migrate({ v: 1, intent: { problem: 'help tenants report safely', protocols: ['atproto'] } });
  assert.equal(m.intent.problem, 'help tenants report safely');
  assert.deepEqual(m.intent.protocols, ['atproto']);
  assert.equal(m.intent.projectName, '');
  assert.deepEqual(m.intent.answers, {});
  assert.deepEqual(m.adjustments, { swaps: {}, removed: [], extra: [] });
});

test('migrate rejects non-v1 / garbage with a fresh default', () => {
  assert.equal(migrate(null).intent.problem, '');
  assert.equal(migrate({ v: 99 }).intent.problem, '');
  assert.equal(migrate('nope').intent.problem, '');
  assert.equal(migrate(undefined).movement, 1);
});

test('migrate deep-copies nested collections (no shared refs with source)', () => {
  const src = { v: 1 as const, adjustments: { swaps: { a: 'x' }, removed: ['r'], extra: [] } };
  const m = migrate(src);
  m.adjustments.removed.push('mutated');
  assert.deepEqual(src.adjustments.removed, ['r']);
});

test('updateSession merges and returns; does not persist without storage', () => {
  const next = updateSession((s) => ({ ...s, intent: { ...s.intent, problem: 'x' } }));
  assert.equal(next.intent.problem, 'x');
  assert.equal(next.v, 1);
  // No localStorage in node, so nothing is persisted — load still returns the default.
  assert.equal(loadSession().intent.problem, '');
});

// ---- migrate hardening: defensive coercion of tampered / legacy storage ----

test('migrate coerces a non-array intent.protocols to [] (consumer does new Set(...))', () => {
  assert.deepEqual(migrate({ v: 1, intent: { protocols: 'atproto' } }).intent.protocols, []);
  assert.deepEqual(migrate({ v: 1, intent: { protocols: ['a', 5, null, 'b'] } }).intent.protocols, ['a', 'b']);
});

test('migrate validates converged shape or nulls it (feeds new Set in the estimator)', () => {
  assert.equal(migrate({ v: 1, converged: { constraints: 'x' } }).converged, null); // no statement
  assert.deepEqual(
    migrate({ v: 1, converged: { statement: 's', constraints: 5, signals: ['realtime'] } }).converged,
    { statement: 's', constraints: [], signals: ['realtime'] },
  );
});

test('migrate clamps movement to 1..4', () => {
  assert.equal(migrate({ v: 1, movement: 99 }).movement, 1);
  assert.equal(migrate({ v: 1, movement: 3 }).movement, 3);
  assert.equal(migrate({ v: 1, movement: '2' }).movement, 1); // wrong type → default
});

test('migrate normalises intent.answers to an object of string | string[]', () => {
  assert.deepEqual(migrate({ v: 1, intent: { answers: ['x'] } }).intent.answers, {}); // array → {}
  assert.deepEqual(
    migrate({ v: 1, intent: { answers: { a: '1', b: 2, c: ['x', 3] } } }).intent.answers,
    { a: '1', c: ['x'] },
  );
});

// ---------------------------------------------------------------------------
// Persistence + cross-island pub/sub — the module's reason to exist. These run
// only in a browser, so we install a minimal localStorage + window (EventTarget)
// and tear it down per test in a finally, leaving the no-storage test above
// (which asserts the absence of storage) untouched.
// ---------------------------------------------------------------------------

const KEY = 'wcb.build-session.v1';

class FakeStorage {
  private m = new Map<string, string>();
  getItem(k: string): string | null { return this.m.has(k) ? (this.m.get(k) as string) : null; }
  setItem(k: string, v: string): void { this.m.set(k, String(v)); }
  removeItem(k: string): void { this.m.delete(k); }
}

type Dom = { storage: FakeStorage; emitStorage: (key: string) => void };

function withFakeDom<T>(run: (dom: Dom) => T, opts: { failWrites?: boolean } = {}): T {
  const storage = new FakeStorage();
  if (opts.failWrites) storage.setItem = () => { throw new Error('QuotaExceededError'); };
  const target = new EventTarget();
  const g = globalThis as Record<string, unknown>;
  const prev = { window: g.window, localStorage: g.localStorage };
  g.window = {
    addEventListener: target.addEventListener.bind(target),
    removeEventListener: target.removeEventListener.bind(target),
    dispatchEvent: target.dispatchEvent.bind(target),
  };
  g.localStorage = storage;
  const emitStorage = (key: string) => {
    const e = new Event('storage') as Event & { key: string };
    e.key = key;
    target.dispatchEvent(e);
  };
  try {
    return run({ storage, emitStorage });
  } finally {
    g.window = prev.window;
    g.localStorage = prev.localStorage;
  }
}

test('saveSession → loadSession round-trips and re-stamps updatedAt', () => {
  withFakeDom(() => {
    const s = defaultSession();
    s.intent.problem = 'help tenants report safely';
    const saved = saveSession(s);
    assert.notEqual(saved.updatedAt, new Date(0).toISOString()); // re-stamped to now
    const loaded = loadSession();
    assert.equal(loaded.intent.problem, 'help tenants report safely');
    assert.equal(loaded.v, 1);
  });
});

test('updateSession persists and notifies same-tab subscribers; unsubscribe stops it', () => {
  withFakeDom(() => {
    const seen: string[] = [];
    const off = subscribeSession((s) => seen.push(s.intent.goal));
    updateSession((s) => ({ ...s, intent: { ...s.intent, goal: 'ship it' } }));
    assert.deepEqual(seen, ['ship it']);
    assert.equal(loadSession().intent.goal, 'ship it'); // actually persisted
    off();
    updateSession((s) => ({ ...s, intent: { ...s.intent, goal: 'again' } }));
    assert.deepEqual(seen, ['ship it']); // no further notifications after unsubscribe
  });
});

test('subscribeSession reacts to another tab via the storage event (only for our key)', () => {
  withFakeDom(({ storage, emitStorage }) => {
    const seen: string[] = [];
    const off = subscribeSession((s) => seen.push(s.intent.problem));
    const other = { ...defaultSession(), intent: { ...defaultSession().intent, problem: 'from tab B' } };
    storage.setItem(KEY, JSON.stringify(other)); // another tab wrote the session
    emitStorage('some.other.key'); // different key → ignored
    assert.deepEqual(seen, []);
    emitStorage(KEY); // our key → reload + notify
    assert.deepEqual(seen, ['from tab B']);
    off();
  });
});

test('clearSession removes the key and notifies with a fresh default', () => {
  withFakeDom(({ storage }) => {
    saveSession({ ...defaultSession(), intent: { ...defaultSession().intent, problem: 'x' } });
    assert.notEqual(storage.getItem(KEY), null);
    const notified: string[] = [];
    const off = subscribeSession((s) => notified.push(s.intent.problem));
    clearSession();
    assert.equal(storage.getItem(KEY), null);
    assert.deepEqual(notified, ['']); // default session broadcast
    assert.equal(loadSession().intent.problem, '');
    off();
  });
});

test('hasSession reflects whether a session has been started', () => {
  withFakeDom(() => {
    assert.equal(hasSession(), false);
    saveSession(defaultSession());
    assert.equal(hasSession(), true);
    clearSession();
    assert.equal(hasSession(), false);
  });
});

test('saveSession degrades silently when the write throws (quota) but still notifies', () => {
  withFakeDom(() => {
    const notified: boolean[] = [];
    const off = subscribeSession(() => notified.push(true));
    const next = saveSession({ ...defaultSession(), intent: { ...defaultSession().intent, problem: 'big' } });
    assert.equal(next.intent.problem, 'big'); // returned in-memory
    assert.deepEqual(notified, [true]); // subscribers still told; flow continues in-memory
    assert.equal(loadSession().intent.problem, ''); // nothing persisted
    off();
  }, { failWrites: true });
});

// ---- Slice A: extensions + mentorReflection fields; Catalog ↔ session wiring ----

test('defaultSession carries the Slice-A fields', () => {
  const s = defaultSession();
  assert.deepEqual(s.extensions, []);
  assert.equal(s.mentorReflection, null);
});

test('migrate coerces extensions: keeps valid, drops malformed / unknown-kind', () => {
  const m = migrate({
    v: 1,
    extensions: [
      { catalogId: 'atproto-api', name: '@atproto/api', kind: 'mcp_stdio' }, // valid
      { catalogId: 'x', name: 'X', kind: 'telepathy' },     // bad kind → dropped
      { name: 'no-id', kind: 'builtin' },                   // missing catalogId → dropped
      'nope',                                               // not an object → dropped
    ],
  });
  assert.deepEqual(m.extensions, [{ catalogId: 'atproto-api', name: '@atproto/api', kind: 'mcp_stdio' }]);
  assert.deepEqual(migrate({ v: 1, extensions: 'not-an-array' }).extensions, []);
});

test('migrate validates mentorReflection shape or nulls it', () => {
  assert.equal(migrate({ v: 1, mentorReflection: { schemaVersion: 2 } }).mentorReflection, null); // wrong version
  assert.equal(migrate({ v: 1, mentorReflection: 'x' }).mentorReflection, null);
  const ok = migrate({
    v: 1,
    mentorReflection: {
      schemaVersion: 1,
      constraints: ['anonymity-first', 5], // non-strings filtered
      proposals: [
        { action: 'add', name: 'atproto-api', why: 'connect' },
        { action: 'teleport', name: 'x', why: 'no' }, // bad action → dropped
        { action: 'remove', name: 'y' },              // missing why → dropped
      ],
    },
  }).mentorReflection;
  assert.deepEqual(ok, {
    schemaVersion: 1,
    constraints: ['anonymity-first'],
    proposals: [{ action: 'add', name: 'atproto-api', why: 'connect' }],
  });
});

test('toggleExtraTool adds, then removes, maintaining seededTool; pure', () => {
  const s0 = defaultSession();
  const s1 = toggleExtraTool(s0, 'atproto-api');
  assert.deepEqual(s1.adjustments.extra, ['atproto-api']);
  assert.equal(s1.seededTool, 'atproto-api'); // adding seeds it (the Studio opens at it)
  const s2 = toggleExtraTool(s1, 'svelte');
  assert.deepEqual(s2.adjustments.extra, ['atproto-api', 'svelte']);
  assert.equal(s2.seededTool, 'svelte');
  const s3 = toggleExtraTool(s2, 'svelte'); // remove the current seed
  assert.deepEqual(s3.adjustments.extra, ['atproto-api']);
  assert.equal(s3.seededTool, null); // removing the seed clears it
  // removing a non-seed leaves seededTool intact
  const s5 = toggleExtraTool(toggleExtraTool(toggleExtraTool(s0, 'a'), 'b'), 'a');
  assert.deepEqual(s5.adjustments.extra, ['b']);
  assert.equal(s5.seededTool, 'b');
  assert.deepEqual(s0.adjustments.extra, []); // original untouched
});

test('Catalog → BuildStudio channel: a catalog write is visible to a Studio-side read', () => {
  withFakeDom(() => {
    // The Catalog island writes via updateSession(toggleExtraTool)…
    updateSession((s) => toggleExtraTool(s, 'atproto-api'));
    // …and the Build Studio reads adjustments.extra + seededTool on mount.
    const seen = loadSession();
    assert.ok(seen.adjustments.extra.includes('atproto-api'));
    assert.equal(seen.seededTool, 'atproto-api');
  });
});

// ---- restoring saved protocol choices into Build Studio ----

test('a saved session holding only a protocol the Studio no longer offers restores nothing, so the default stands', () => {
  const m = migrate({ v: 1, intent: { problem: 'help tenants report safely', protocols: ['retired-protocol'] } });
  assert.deepEqual(m.intent.protocols, ['retired-protocol']); // migrate keeps the stored value…
  assert.deepEqual(restorableProtocols(m.intent.protocols), []); // …the Studio restores none of it
});

test('a saved session mixing an unoffered protocol with general restores only general', () => {
  const m = migrate({ v: 1, intent: { protocols: ['retired-protocol', 'general'] } });
  assert.deepEqual(restorableProtocols(m.intent.protocols), ['general']);
});

test('restorableProtocols keeps offered values in saved order without duplicates', () => {
  assert.deepEqual(restorableProtocols(['general', 'atproto', 'general', 'x']), ['general', 'atproto']);
  assert.deepEqual([...STUDIO_PROTOCOLS], ['atproto', 'lightning', 'cashu', 'general']);
});

test('migrate keeps a well-formed plan record and drops anything else', () => {
  assert.equal(migrate({ v: 1 }).plan, null, 'sessions saved before plans existed still open');
  const plan = { briefId: 'b1', leftOut: [{ title: 'Map tool', status: 'unmatched_dependency' }] };
  assert.deepEqual(migrate({ v: 1, plan }).plan, plan);
  assert.deepEqual(
    migrate({ v: 1, plan: { briefId: 'b1', leftOut: [{ title: 'x', status: 'matched_fine' }, { title: 3, status: 'blocked' }, null, { title: 'y', status: 'blocked', extra: 1 }] } }).plan,
    { briefId: 'b1', leftOut: [{ title: 'y', status: 'blocked' }] },
  );
  for (const bad of ['x', 7, [], {}, { briefId: 4, leftOut: [] }]) assert.equal(migrate({ v: 1, plan: bad }).plan, null);
});

test('isStarted is true only when there is work to come back to', () => {
  const s = defaultSession();
  assert.equal(isStarted(s), false);
  assert.equal(isStarted({ ...s, intent: { ...s.intent, protocols: ['atproto'] } }), false, 'the default network is not work');
  assert.equal(isStarted({ ...s, intent: { ...s.intent, protocols: ['made-up'] } }), false, 'a network the Studio does not offer is not restored');
  assert.equal(isStarted({ ...s, intent: { ...s.intent, protocols: ['cashu'] } }), true, 'a changed network is work');
  assert.equal(isStarted({ ...s, intent: { ...s.intent, protocols: ['atproto', 'cashu'] } }), true);
  assert.equal(isStarted({ ...s, intent: { ...s.intent, problem: 'x' } }), true);
  assert.equal(isStarted({ ...s, adjustments: { ...s.adjustments, extra: ['openmls'] } }), true);
  assert.equal(isStarted({ ...s, plan: { briefId: 'b', leftOut: [] } }), true);
});
