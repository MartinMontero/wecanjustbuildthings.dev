#!/usr/bin/env node
/**
 * Rebuilds alfred-site/ binary assets before
 * `wrangler deploy --config wrangler.alfred.jsonc` uploads them.
 *
 * Two acquisition paths, both sha256-verified against assets/manifest.json
 * (fail closed — a corrupt or tampered asset aborts the deploy, never ships):
 *
 *   - Fonts (8 .woff2): decoded from *.b64 text stored in git. The repository's
 *     text-only write channel cannot carry arbitrary bytes; base64 text keeps
 *     every asset reviewable and deterministic.
 *   - Brand marks (2 .png): fetched from the canonical source — the
 *     MartinMontero/Alfred release the page documents (pinned tag below), where
 *     these exact bytes were verified to live. Single source of truth; no
 *     binary duplication in this repo.
 *
 * Idempotent: an asset whose sha256 already matches is left untouched, so
 * offline deploys work once the files exist locally.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const site = join(dirname(fileURLToPath(import.meta.url)), '..', 'alfred-site');
const manifest = JSON.parse(
  readFileSync(join(site, 'assets', 'manifest.json'), 'utf8'),
);

// Pinned canonical source for the brand marks (byte-verified against this
// manifest at integration time). Bump when Alfred's release ships new marks.
const ALFRED_TAG = 'v0.1.0-beta.6';
const MARK_SOURCES = {
  'assets/alfred-mark.png':
    `https://raw.githubusercontent.com/MartinMontero/Alfred/${ALFRED_TAG}/public/alfred-mark.png`,
  'assets/alfred-mark-1024.png':
    `https://raw.githubusercontent.com/MartinMontero/Alfred/${ALFRED_TAG}/assets/brand/alfred-mark-1024.png`,
};

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function fetchBytes(url, tries = 3) {
  let lastError;
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (res.ok) return new Uint8Array(await res.arrayBuffer());
      lastError = new Error(`HTTP ${res.status}`);
    } catch (err) {
      lastError = err;
    }
  }
  throw lastError;
}

let processed = 0;
for (const [rel, expected] of Object.entries(manifest)) {
  const target = join(site, rel);
  if (existsSync(target) && sha256(readFileSync(target)) === expected) {
    processed++;
    continue; // already correct — offline-friendly and idempotent
  }

  let bytes;
  if (MARK_SOURCES[rel]) {
    process.stdout.write(`fetch ${rel} … `);
    bytes = await fetchBytes(MARK_SOURCES[rel]);
    console.log('done');
  } else {
    const b64 = readFileSync(join(site, rel + '.b64'), 'utf8').replace(/\s+/g, '');
    bytes = Buffer.from(b64, 'base64');
  }

  const actual = sha256(bytes);
  if (actual !== expected) {
    console.error(`alfred-site asset hash mismatch: ${rel}`);
    console.error(`  expected ${expected}`);
    console.error(`  got      ${actual}`);
    process.exit(1);
  }
  writeFileSync(target, bytes);
  processed++;
}
console.log(`alfred-site assets verified: ${processed} files`);
