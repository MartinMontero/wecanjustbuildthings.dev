import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JoseKey } from '@atproto/jwk-jose';
import {
  isValidHandle, normalizeHandle, blueskyClientMetadata, newOAuthState,
  sanitizeEdgeRequestInit, installEdgeRequestShim, edgeFetch, blueskyAuthorizeUrl,
  MAX_SIGN_IN_RESPONSE_BYTES, type BlueskyEnv,
} from '../auth/bluesky.ts';
import type { KVNamespace } from '../auth/cf.ts';

function fakeKV(): KVNamespace {
  const store = new Map<string, string>();
  return {
    async get(k) { return store.has(k) ? store.get(k)! : null; },
    async put(k, v) { store.set(k, v); },
    async delete(k) { store.delete(k); },
    async list(options) {
      const prefix = options?.prefix ?? '';
      return { keys: [...store.keys()].filter((k) => k.startsWith(prefix)).map((name) => ({ name })), list_complete: true };
    },
  };
}

const SITE = 'https://wecanjustbuildthings.dev';

async function envWithKey(): Promise<BlueskyEnv> {
  const key = await JoseKey.generate(['ES256'], 'test-signing-1');
  return { ATPROTO: fakeKV(), SITE_URL: SITE, BLUESKY_PRIVATE_KEY_JWK: JSON.stringify(key.privateJwk) };
}

test('normalizeHandle lowercases, trims, and strips a leading @', () => {
  assert.equal(normalizeHandle('  Alice.BSKY.Social '), 'alice.bsky.social');
  assert.equal(normalizeHandle('@Bob.example.com'), 'bob.example.com');
});

test('isValidHandle accepts real handles and supported DIDs', () => {
  for (const h of [
    'alice.bsky.social', 'example.com', 'a.bc', 'sub.domain.example.org',
    '@alice.bsky.social', 'did:plc:ewvi7nxzyoun6zhxrhs64oiz', 'did:web:example.com',
  ]) {
    assert.ok(isValidHandle(h), `should accept ${h}`);
  }
});

test('isValidHandle rejects garbage, bare words, schemes, and bad DIDs', () => {
  for (const h of [
    '', 'a', 'nodot', 'foo..bar', 'http://x.com', 'has space.com',
    'did:foo:bar', 'x'.repeat(254) + '.com',
  ]) {
    assert.ok(!isValidHandle(h), `should reject ${JSON.stringify(h)}`);
  }
});

test('blueskyClientMetadata: correct ids, least-privilege scope, and DPoP binding', async () => {
  const md = await blueskyClientMetadata(await envWithKey());
  assert.equal(md.client_id, `${SITE}/api/auth/bluesky/client-metadata.json`);
  assert.deepEqual(md.redirect_uris, [`${SITE}/api/auth/bluesky/callback`]);
  assert.equal(md.scope, 'atproto'); // identity only — never transition:generic
  assert.equal(md.token_endpoint_auth_method, 'private_key_jwt');
  assert.equal(md.token_endpoint_auth_signing_alg, 'ES256');
  assert.equal(md.dpop_bound_access_tokens, true);
  assert.deepEqual(md.response_types, ['code']);
  assert.ok(md.grant_types?.includes('authorization_code'));
  assert.ok(md.grant_types?.includes('refresh_token'));
});

test('newOAuthState is a unique 256-bit (64 hex) CSPRNG token for browser-bound state', () => {
  // The login-CSRF defense: this token is set as the bsky_state cookie at sign-in
  // start AND passed as the OAuth app-level `state`, so the callback can prove the
  // completing browser is the one that started. It must be unguessable + unique.
  const a = newOAuthState(), b = newOAuthState();
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.notEqual(a, b);
});

// NOTE: the end-to-end callback state-match rejection (blueskyCallback throwing on a
// missing/mismatched cookie) needs a live PDS OAuth response to reach the check, so it
// is covered by integration testing, not this offline unit suite. The token generator
// above and the handler wiring (worker/tests/routing.test.ts) are what's unit-tested.

// --- Workers edge-runtime redirect:'error' handling (bluesky-social/atproto#3292) ---
// @atproto's resolvers issue fetch/Request with redirect:'error', which workerd
// rejects at Request CONSTRUCTION. The fix is one sanitizer wired into two seams:
// a Request-constructor shim (for `new Request` sites — DID/metadata resolvers) and
// an injected fetch (for direct fetch(url,init) sites — the XRPC handle resolver).
// The runtime's construction-time REJECTION isn't reproducible here (Node's fetch
// accepts 'error'), so we unit-test the sanitizer/shim/fetch mapping logic; the
// live authorize() round-trip on the Workers runtime is the operator's prod re-test.

test('sanitizeEdgeRequestInit maps redirect:"error"→"manual", preserves everything else, no mutation', () => {
  assert.deepEqual(
    sanitizeEdgeRequestInit({ redirect: 'error', headers: { a: '1' }, cache: 'no-cache' }),
    { redirect: 'manual', headers: { a: '1' }, cache: 'no-cache' },
  );
  assert.deepEqual(sanitizeEdgeRequestInit({ redirect: 'follow' }), { redirect: 'follow' });
  assert.equal(sanitizeEdgeRequestInit(undefined), undefined);
  const orig: RequestInit = { redirect: 'error' };
  sanitizeEdgeRequestInit(orig);
  assert.equal(orig.redirect, 'error', 'input is not mutated (returns a copy)');
});

test('installEdgeRequestShim routes new Request(...) construction through the sanitizer (idempotent)', () => {
  const Native = globalThis.Request;
  try {
    installEdgeRequestShim();
    const Wrapped = globalThis.Request;
    assert.notEqual(Wrapped, Native, 'Request constructor is wrapped');
    installEdgeRequestShim();
    assert.equal(globalThis.Request, Wrapped, 'idempotent — never double-wrapped');
    // The load-bearing behavior: a redirect:"error" construction yields manual mode
    // (on workerd this is what averts the construction-time TypeError).
    assert.equal(new Request('https://x/', { redirect: 'error' }).redirect, 'manual');
    assert.equal(new Request('https://x/', { redirect: 'follow' }).redirect, 'follow');
    assert.equal(new Request('https://x/').redirect, 'follow'); // default untouched
  } finally {
    globalThis.Request = Native; // restore native for the rest of the suite
  }
});

test('edgeFetch routes direct fetch(url, init) calls through the sanitizer', async () => {
  const seen: Array<{ init?: RequestInit }> = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (_input: unknown, init?: RequestInit) => {
    seen.push({ init });
    return new Response('ok');
  }) as typeof fetch;
  try {
    await edgeFetch('https://x/', { redirect: 'error', headers: { accept: 'application/json' } });
    assert.equal(seen[0]!.init!.redirect, 'manual');
    assert.deepEqual(seen[0]!.init!.headers, { accept: 'application/json' });
    await edgeFetch('https://x/'); // no init → passes through untouched
    assert.equal(seen[1]!.init, undefined);
  } finally {
    globalThis.fetch = realFetch;
  }
});

// --- Sign-in reads documents from servers we don't control, so their size is capped ---

/** Run `fn` with globalThis.fetch answering from `reply`, then restore it. */
async function withFetch(reply: (url: string) => Response, fn: () => Promise<void>) {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (input: string | URL | Request) =>
    reply(input instanceof Request ? input.url : String(input))) as typeof fetch;
  try {
    await fn();
  } finally {
    globalThis.fetch = realFetch;
  }
}

/** A body of `chunks` x 16 KB that records how much was read and whether it was dropped. */
function countedBody(chunks: number) {
  const seen = { bytes: 0, cancelled: false };
  const stream = new ReadableStream<Uint8Array>({
    pull(controller) {
      if (seen.bytes >= chunks * 16384) return controller.close();
      seen.bytes += 16384;
      controller.enqueue(new Uint8Array(16384).fill(32));
    },
    cancel() { seen.cancelled = true; },
  });
  return { stream, seen };
}

test('edgeFetch stops reading a response that passes the size limit', async () => {
  const { stream, seen } = countedBody(1000);
  await withFetch(() => new Response(stream), async () => {
    await assert.rejects(edgeFetch('https://x/'), /response is too large/);
  });
  assert.ok(seen.cancelled, 'the rest of the body is dropped');
  assert.ok(seen.bytes <= MAX_SIGN_IN_RESPONSE_BYTES + 3 * 16384, `read ${seen.bytes} bytes`);
});

test('edgeFetch refuses a response that declares itself too large', async () => {
  const { stream, seen } = countedBody(1000);
  const headers = { 'content-length': String(MAX_SIGN_IN_RESPONSE_BYTES + 1) };
  await withFetch(() => new Response(stream, { headers }), async () => {
    await assert.rejects(edgeFetch('https://x/'), /response is too large/);
  });
  assert.ok(seen.cancelled && seen.bytes <= 16384, 'nothing beyond the first buffered chunk is read');
});

test('edgeFetch hands back a normal response intact, up to exactly the limit', async () => {
  const body = JSON.stringify({ pad: 'x'.repeat(MAX_SIGN_IN_RESPONSE_BYTES - 10) });
  assert.equal(body.length, MAX_SIGN_IN_RESPONSE_BYTES);
  const reply = () => {
    const res = new Response(body, { status: 401, statusText: 'Nope', headers: { 'dpop-nonce': 'n1', 'content-type': 'application/json' } });
    Object.defineProperty(res, 'url', { value: 'https://x/final' });
    return res;
  };
  await withFetch(reply, async () => {
    const res = await edgeFetch('https://x/');
    assert.deepEqual([res.status, res.statusText, res.url], [401, 'Nope', 'https://x/final']);
    assert.equal(res.headers.get('dpop-nonce'), 'n1');
    assert.equal(res.headers.get('content-type'), 'application/json');
    assert.equal(await res.clone().text(), body);
    assert.equal(await res.text(), body);
  });
  await withFetch(() => new Response(null, { status: 204 }), async () => {
    assert.equal((await edgeFetch('https://x/')).status, 204);
  });
});

test('sign-in gives up on an oversized identity document instead of reading it all', async () => {
  const NativeRequest = globalThis.Request;
  const { stream, seen } = countedBody(1000);
  const asked: string[] = [];
  try {
    await withFetch((url) => {
      asked.push(url);
      return new Response(stream, { headers: { 'content-type': 'application/did+ld+json' } });
    }, async () => {
      await assert.rejects(blueskyAuthorizeUrl(await envWithKey(), 'did:web:example.com'));
    });
  } finally {
    globalThis.Request = NativeRequest;
  }
  assert.deepEqual(asked, ['https://example.com/.well-known/did.json']);
  assert.ok(seen.cancelled && seen.bytes <= MAX_SIGN_IN_RESPONSE_BYTES + 3 * 16384, `read ${seen.bytes} bytes`);
});

test('blueskyClientMetadata publishes ONLY the public key (never the private "d")', async () => {
  const md = await blueskyClientMetadata(await envWithKey());
  const keys = md.jwks?.keys ?? [];
  assert.equal(keys.length, 1);
  const jwk = keys[0] as Record<string, unknown>;
  assert.equal(jwk.kty, 'EC');
  assert.equal(jwk.crv, 'P-256');
  assert.equal(jwk.kid, 'test-signing-1');
  assert.equal(jwk.d, undefined, 'private component "d" must NOT be published');
  assert.ok(jwk.x && jwk.y, 'public coordinates must be present');
});
