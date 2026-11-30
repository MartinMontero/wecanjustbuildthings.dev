#!/usr/bin/env node
/**
 * Rebuilds alfred-site/ binary assets before
 * `wrangler deploy --config wrangler.alfred.jsonc` uploads them.
 *
 * Every binary asset is fetched from a pinned canonical source and
 * sha256-verified against assets/manifest.json (fail closed — a corrupt
 * or tampered asset aborts the deploy, never ships):
 *
 *   - Fonts (8 .woff2): fetched from @fontsource packages pinned at
 *     FONT_VERSION below, served via jsDelivr. The manifest hashes were
 *     verified byte-for-byte against these exact pinned files at
 *     integration time. Nothing font-binary is stored in this repository.
 *   - Brand marks (2 .png): fetched from the canonical source — the
 *     MartinMontero/Alfred release the page documents (pinned tag below),
 *     where these exact bytes were verified to live. Single source of
 *     truth; no binary duplication in this repo.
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

// Pinned canonical sources for the binary assets (byte-verified against
// this manifest at integration time). Bump deliberately, never casually.
const FONT_VERSION = '5.3.0';
const FONT_SOURCES = {
  'assets/fonts/inter-400.woff2': `https://cdn.jsdelivr.net/npm/@fontsource/inter@${FONT_VERSION}/files/inter-latin-400-normal.woff2`,
  'assets/fonts/inter-500.woff2': `https://cdn.jsdelivr.net/npm/@fontsource/inter@${FONT_VERSION}/files/inter-latin-500-normal.woff2`,
  'assets/fonts/inter-600.woff2': `https://cdn.jsdelivr.net/npm/@fontsource/inter@${FONT_VERSION}/files/inter-latin-600-normal.woff2`,
  'assets/fonts/inter-700.woff2': `https://cdn.jsdelivr.net/npm/@fontsource/inter@${FONT_VERSION}/files/inter-latin-700-normal.woff2`,
  'assets/fonts/jetbrains-mono-400.woff2': `https://cdn.jsdelivr.net/npm/@fontsource/jetbrains-mono@${FONT_VERSION}/files/jetbrains-mono-latin-400-normal.woff2`,
  'assets/fonts/jetbrains-mono-500.woff2': `https://cdn.jsdelivr.net/npm/@fontsource/jetbrains-mono@${FONT_VERSION}/files/jetbrains-mono-latin-500-normal.woff2`,
  'assets/fonts/merriweather-400.woff2': `https://cdn.jsdelivr.net/npm/@fontsource/merriweather@${FONT_VERSION}/files/merriweather-latin-400-normal.woff2`,
  'assets/fonts/merriweather-700.woff2': `https://cdn.jsdelivr.net/npm/@fontsource/merriweather@${FONT_VERSION}/files/merriweather-latin-700-normal.woff2`,
};
const ALFRED_TAG = 'v0.1.0-beta.6';
const MARK_SOURCES = {
  'assets/alfred-mark.png':
    `https://raw.githubusercontent.com/MartinMontero/Alfred/${ALFRED_TAG}/public/alfred-mark.png`,
  'assets/alfred-mark-1024.png':
    `https://raw.githubusercontent.com/MartinMontero/Alfred/${ALFRED_TAG}/assets/brand/alfred-mark-1024.png`,
};
const SOURCES = { ...FONT_SOURCES, ...MARK_SOURCES };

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

  const source = SOURCES[rel];
  if (!source) {
    console.error(`alfred-site: no pinned source registered for ${rel}`);
    process.exit(1);
  }
  process.stdout.write(`fetch ${rel} … `);
  const bytes = await fetchBytes(source);
  console.log('done');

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
