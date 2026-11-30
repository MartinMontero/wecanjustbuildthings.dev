# alfred-site/ — alfred.wecanjustbuildthings.dev

The official public explainer and download page for **Alfred** (the Windows
desktop companion from the BuilderOS project). A standalone static site —
plain semantic HTML, custom CSS, vanilla JS, no framework and no build step.
It is a website *about* Alfred; Alfred itself is not hosted here.

## Deploy

```sh
npm run deploy:alfred        # wrangler deploy --config wrangler.alfred.jsonc
npm run deploy:alfred:dry    # dry-run
```

This deploys the separate `alfred` Worker (`wrangler.alfred.jsonc`), attaches
the custom domain `alfred.wecanjustbuildthings.dev` (Cloudflare manages the
DNS record), and uploads this directory as static assets. The main site's
Workers Builds pipeline does **not** deploy this Worker — after editing files
here, merge to main and then run the deploy command above.

## Update workflow

1. Edit the files in this directory (keep asset paths relative — the page is
   served at the host root but must also survive path-prefix serving).
2. If any executable inline `<script>` block changes, recompute its CSP hash
   and update `_headers` (the current hash pins the head theme script).
3. Verify locally (serve this directory statically, click through themes,
   tabs, disclosures, download links; confirm zero console errors).
4. Merge to main, then `npm run deploy:alfred`.

## Security headers / CSP

`_headers` ships the always-on transport/clickjacking headers and a
hash-based Content-Security-Policy in **Report-Only** mode, reporting to
`/api/csp-report` (handled by `worker-alfred/`). This mirrors the main site's
soak discipline: the enforce flip is an owner decision, made only after the
Workers Logs show a clean soak window.

## Binary assets: pinned-source fetch, zero binaries in git

`npm run deploy:alfred` first runs `scripts/alfred-assets.mjs`, which rebuilds
the binary assets in place and **fails closed** on any sha256 mismatch
(`assets/manifest.json`):

- **Fonts** (8 `.woff2`) are fetched at deploy time from `@fontsource`
  packages pinned at `FONT_VERSION` in the script (currently 5.3.0), served
  via jsDelivr. The manifest hashes were verified byte-for-byte against those
  exact pinned files at integration time, so every fetch is checksum-gated.
  No font binary is stored in this repository — only the `OFL-*.txt` licenses
  sit beside the build outputs.
- **Brand marks** (2 `.png`) are fetched at deploy time from the canonical
  source — `MartinMontero/Alfred`, pinned to the `v0.1.0-beta.6` tag these
  bytes were verified against — so there is one source of truth for Alfred
  brand assets.

Deploys after the first one skip any fetch whose local file already matches
the manifest hash (offline-friendly). The decoded `.png` / `.woff2` files are
gitignored build outputs, never committed.

To replace a font: pick the exact `@fontsource/<family>` file, put its sha256
in `assets/manifest.json`, and add its pinned URL to `FONT_SOURCES` in the
script. To replace the marks: ship them in the Alfred repo first and bump
`ALFRED_TAG` / `MARK_SOURCES` in the script.

## Provenance / licensing

- `assets/alfred-mark.png`, `assets/alfred-mark-1024.png` — official Alfred
  brand marks, copied from the public `MartinMontero/Alfred` repository
  (Alfred is AGPL-3.0-or-later; upstream Onyx attribution in that repo's
  `ATTRIBUTION.md`).
- `assets/fonts/` — Merriweather, Inter, JetBrains Mono, self-hosted under the
  SIL Open Font License 1.1 (`OFL-*.txt` sit beside the files). Font bytes are
  the pinned `@fontsource` 5.3.0 latin subsets, fetched and hash-verified by
  `scripts/alfred-assets.mjs` at deploy time (see above).
- Page copy is grounded in the BuilderOS canon and the live Alfred, Holmes,
  GooseClaw and WCJBT repositories; primary-source links sit beside the claims
  on the page itself.

## Relationship to the rest of this repo

This directory is intentionally outside `public/` and untouched by the Astro
build: the Alfred site must not be published at `wecanjustbuildthings.dev/alfred/`,
and the main site's build/deploy must stay zero-risk when the Alfred page
changes. The two sites share nothing at runtime except the account.
