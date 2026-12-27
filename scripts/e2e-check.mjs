/**
 * Behavioral E2E gate for the interactive islands. Boots the built site with
 * `astro preview` and drives the REAL hydrated components in headless Chromium —
 * coverage the in-process unit suite (node:test) can't give, because the islands only
 * exist after Astro hydration. Mirrors scripts/a11y-check.mjs (same preview + browser
 * pattern, no new dependencies; uses node:assert for checks).
 *
 * Run `npm run build` first, then `node scripts/e2e-check.mjs` (or `npm run test:e2e`).
 * Add a new island spec by pushing onto TESTS — each gets a fresh context (so
 * localStorage is isolated) and a page.
 */
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const PORT = 4398;
const BASE = `http://localhost:${PORT}`;
const SESSION_KEY = 'wcb.build-session.v1';

/** Use a preinstalled Chromium if present (matches a11y-check.mjs), else Playwright's. */
function findChromium() {
  if (process.env.CHROME_PATH && existsSync(process.env.CHROME_PATH)) return process.env.CHROME_PATH;
  const base = '/opt/pw-browsers';
  if (!existsSync(base)) return undefined;
  const dir = readdirSync(base).find((d) => /^chromium-\d+$/.test(d));
  if (!dir) return undefined;
  const bin = `${base}/${dir}/chrome-linux/chrome`;
  return existsSync(bin) ? bin : undefined;
}

async function waitForServer(url, tries = 60) {
  for (let i = 0; i < tries; i += 1) {
    try {
      const res = await fetch(url);
      if (res.ok) return true;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  return false;
}

/** Read + parse the shared build session out of the page's localStorage. */
const readSession = (page) =>
  page.evaluate((k) => JSON.parse(localStorage.getItem(k) ?? 'null'), SESSION_KEY);

/** Run `fn` with a page in its own browser context, always closed afterwards. */
async function withPage(browser, options, fn) {
  const ctx = await browser.newContext(options);
  ctx.setDefaultTimeout(8000);
  try {
    await fn(await ctx.newPage());
  } finally {
    await ctx.close();
  }
}

// ---- specs (extend this list as islands gain behavior) --------------------------
const TESTS = [
  {
    name: 'Catalog: "Add to build" stages a tool, shows the tray, and seeds the Studio link',
    async run(browser) {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      try {
        await page.goto(`${BASE}/catalog/`, { waitUntil: 'load' });
        const btn = page.locator('.card-build').first(); // only tool cards have it
        await btn.waitFor({ state: 'visible', timeout: 20000 });
        assert.equal(await btn.getAttribute('aria-pressed'), 'false', 'starts un-pressed');
        assert.equal(await page.locator('.build-tray').count(), 0, 'tray hidden until something is staged');

        await btn.click();

        assert.equal(await btn.getAttribute('aria-pressed'), 'true', 'toggles to pressed');
        const tray = page.locator('.build-tray');
        await tray.waitFor({ state: 'visible', timeout: 5000 });
        assert.match(await tray.locator('.build-tray__count').innerText(), /\b1\b/, 'tray shows count 1');

        const session = await readSession(page);
        assert.ok(session, 'session persisted to localStorage');
        assert.equal(session.adjustments.extra.length, 1, 'one tool staged');
        const tool = session.adjustments.extra[0];
        assert.equal(session.seededTool, tool, 'adding seeds the tool (the Studio opens at it)');

        const href = await tray.locator('.build-tray__cta').getAttribute('href');
        assert.ok(href.includes('/build/?seed='), `CTA opens the Studio oriented: ${href}`);
        assert.ok(href.includes(encodeURIComponent(tool)), 'CTA seeds the staged tool');
      } finally {
        await ctx.close();
      }
    },
  },
  {
    name: 'Catalog: toggling off removes the tool and hides the tray',
    async run(browser) {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      try {
        await page.goto(`${BASE}/catalog/`, { waitUntil: 'load' });
        const btn = page.locator('.card-build').first();
        await btn.waitFor({ state: 'visible', timeout: 20000 });
        await btn.click(); // add
        assert.equal(await btn.getAttribute('aria-pressed'), 'true');
        await btn.click(); // remove
        assert.equal(await btn.getAttribute('aria-pressed'), 'false', 'toggles back off');
        await page.locator('.build-tray').waitFor({ state: 'detached', timeout: 5000 });
        const session = await readSession(page);
        assert.equal(session.adjustments.extra.length, 0, 'nothing staged');
        assert.equal(session.seededTool, null, 'removing the seed clears it');
      } finally {
        await ctx.close();
      }
    },
  },
  {
    name: 'Catalog: staged selection survives a reload (reads the session on mount)',
    async run(browser) {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      try {
        await page.goto(`${BASE}/catalog/`, { waitUntil: 'load' });
        const btn = page.locator('.card-build').first();
        await btn.waitFor({ state: 'visible', timeout: 20000 });
        await btn.click();
        const staged = (await readSession(page)).adjustments.extra[0];

        await page.reload({ waitUntil: 'load' });
        const again = page.locator('.card-build').first(); // stable sort ⇒ same first tool
        await again.waitFor({ state: 'visible', timeout: 20000 });
        assert.equal(await again.getAttribute('aria-pressed'), 'true', 'still shows "in your build" after reload');
        assert.match(await page.locator('.build-tray__count').innerText(), /\b1\b/, 'tray restored');
        assert.equal((await readSession(page)).adjustments.extra[0], staged, 'same tool persisted');
      } finally {
        await ctx.close();
      }
    },
  },
  {
    name: 'Build Studio: "Open in Goose" renders an explain panel + a goose:// recipe deeplink',
    async run(browser) {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      try {
        await page.goto(`${BASE}/build/`, { waitUntil: 'load' });
        // Jump to the hand-off step (its nav button is only disabled while loading).
        await page.waitForFunction(
          () => {
            const b = document.querySelector('ol.steps li:nth-child(3) button');
            return b && !b.disabled;
          },
          { timeout: 20000 },
        );
        await page.locator('ol.steps li:nth-child(3) button').click();
        await page.getByText('Run it with Goose', { exact: true }).click();

        // Explain-before-launch is shown, and the one-click deeplink is a goose:// recipe URL.
        await page.locator('.goose-explain').waitFor({ state: 'visible', timeout: 5000 });
        const link = page.locator('a.primary[href^="goose://recipe?config="]');
        await link.waitFor({ state: 'visible', timeout: 5000 });
        const href = await link.getAttribute('href');
        assert.ok(href && href.startsWith('goose://recipe?config='), 'deeplink is a goose recipe URL');
        assert.ok(href.length > 'goose://recipe?config='.length + 40, 'config payload is non-trivial');
      } finally {
        await ctx.close();
      }
    },
  },
  {
    name: 'Build Studio: pasting a Goose response reflects proposals screened against the catalog',
    async run(browser) {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      try {
        await page.goto(`${BASE}/build/`, { waitUntil: 'load' });
        // Reach the blueprint step (its nav button is only disabled while loading).
        await page.waitForFunction(
          () => {
            const b = document.querySelector('ol.steps li:nth-child(2) button');
            return b && !b.disabled;
          },
          { timeout: 20000 },
        );
        await page.locator('ol.steps li:nth-child(2) button').click();

        // Borrow a real tool name from the rendered blueprint — guaranteed to be in the
        // eligible catalog the reflection gates against, so the proposal must survive.
        const tool = (await page.locator('.fits a').first().innerText()).trim();
        assert.ok(tool.length, 'blueprint names at least one tool');

        // Open the "refine with your agent" paste flow and paste a structured response
        // shaped like the recipe's response.json_schema ({ constraints, proposals }).
        await page.locator('details.refine > summary').click();
        const response = JSON.stringify({
          constraints: ['privacy-first'],
          proposals: [{ action: 'add', name: tool, why: 'e2e: brought back from a Goose run' }],
        });
        await page.locator('details.refine textarea').fill(response);
        await page.locator('details.refine button.primary').click();

        // The proposal renders, screened against the verified catalog (name + a
        // verification badge), and a click marks it applied — the full deterministic
        // paste → reflect → apply seam, with no model call anywhere.
        const proposal = page.locator('.proposals .proposal').first();
        await proposal.waitFor({ state: 'visible', timeout: 5000 });
        const propText = await proposal.locator('.prop-name').innerText();
        assert.ok(propText.includes(tool), `proposal names the tool: ${propText}`);
        assert.equal(await proposal.locator('.vbadge').count(), 1, 'proposal carries catalog verification metadata');

        await proposal.locator('button.apply').click();
        await proposal.locator('.applied').waitFor({ state: 'visible', timeout: 5000 });

        // The reflection itself persisted to the shared session (survives reload).
        const session = await readSession(page);
        assert.equal(session.mentorReflection?.schemaVersion, 1, 'reflection stored on the session');
        assert.ok(
          session.mentorReflection.proposals.some((p) => p.name.toLowerCase() === tool.toLowerCase()),
          'the pasted proposal is in the persisted reflection',
        );
      } finally {
        await ctx.close();
      }
    },
  },
  {
    name: 'Build Studio: an authored skill persists to the session and folds into the Goose deeplink (Slice E)',
    async run(browser) {
      const ctx = await browser.newContext();
      const page = await ctx.newPage();
      try {
        await page.goto(`${BASE}/build/`, { waitUntil: 'load' });
        await page.waitForFunction(
          () => {
            const b = document.querySelector('ol.steps li:nth-child(2) button');
            return b && !b.disabled;
          },
          { timeout: 20000 },
        );
        await page.locator('ol.steps li:nth-child(2) button').click();

        // Author a skill via the capture form (name + steps, one per line).
        const step = 'Encrypt everything; two organizers hold the keys';
        await page.locator('.skill-capture input').nth(0).fill('Vault Handling');
        await page.locator('.skill-capture input').nth(1).fill('Keep member data sealed');
        await page.locator('.skill-capture textarea').fill(`Use a chosen handle\n${step}`);
        await page.locator('.skill-capture button.primary').click();

        // It renders as an authored skill card and persists to the shared session.
        await page.locator('.skill-capture .skillcard').first().waitFor({ state: 'visible', timeout: 5000 });
        const session = await readSession(page);
        assert.equal(session.skills?.length, 1, 'skill persisted to the session');
        assert.equal(session.skills[0].name, 'vault-handling', 'skill stored slug-named');
        assert.deepEqual(session.skills[0].steps, ['Use a chosen handle', step], 'method captured verbatim');

        // Hand off to Goose: the deeplink recipe must carry the method INLINE (Option 2),
        // and the explain panel must orient the builder that their skills are folded in.
        await page.locator('ol.steps li:nth-child(3) button').click();
        await page.getByText('Run it with Goose', { exact: true }).click();
        await page.locator('.goose-explain').waitFor({ state: 'visible', timeout: 5000 });
        assert.match(
          await page.locator('.goose-explain').innerText(),
          /folded into this recipe/,
          'explain panel tells the builder their skills are folded in',
        );

        const href = await page.locator('a.primary[href^="goose://recipe?config="]').getAttribute('href');
        assert.ok(href, 'a one-click deeplink exists (one small skill stays within budget)');
        const config = decodeURIComponent(href.slice('goose://recipe?config='.length));
        const recipe = JSON.parse(Buffer.from(config, 'base64').toString('utf8'));
        assert.match(recipe.instructions, /Skill — Vault Handling/, 'skill folded into the deeplink instructions');
        assert.ok(recipe.instructions.includes(step), 'the actual method step rides inside the deeplink');
        assert.ok(!recipe.sub_recipes, 'no path-based sub_recipes travel in a URL');
      } finally {
        await ctx.close();
      }
    },
  },
  // ---- menu ----
  {
    name: 'Every public address still works',
    async run() {
      const routes = JSON.parse(readFileSync('data/public-routes.json', 'utf8'));
      assert.ok(routes.length > 80, 'the recorded list is present');
      assert.deepEqual(routes.filter((r) => !existsSync(`dist${r}index.html`)), [], 'missing pages');
    },
  },
  {
    name: 'Menu marks the current destination',
    async run(browser) {
      await withPage(browser, {}, async (page) => {
        for (const [path, want] of [
          ['/', '/'],
          ['/es/catalog/atproto-api/', '/es/catalog/'],
          ['/ar/build/models/', '/ar/build/'],
          ['/policies/', '/start/'],
          ['/404.html', null],
        ]) {
          await page.goto(`${BASE}${path}`, { waitUntil: 'load' });
          assert.equal(await page.locator('a.wcb-nav__link').count(), 5, `${path} has five links`);
          const current = await page
            .locator('a.wcb-nav__link[aria-current="page"]')
            .evaluateAll((els) => els.map((el) => el.getAttribute('href')));
          assert.deepEqual(current, want ? [want] : [], `${path} current item`);
        }
      });
    },
  },
  {
    name: 'Rail never covers content',
    async run(browser) {
      for (const viewport of [{ width: 1280, height: 900 }, { width: 640, height: 900 }]) {
        await withPage(browser, { viewport }, async (page) => {
          for (const path of ['/', '/start/', '/build/', '/ar/start/']) {
            await page.goto(`${BASE}${path}`, { waitUntil: 'load' });
            const at = `${path} at ${viewport.width}px`;
            const rail = await page.locator('nav.wcb-nav').boundingBox();
            assert.ok(rail && rail.height > 600, `${at}: the menu is a rail`);
            for (const sel of ['main', 'header.header', '.sidebar-pane', 'mobile-starlight-toc nav']) {
              const el = page.locator(sel).first();
              if (!(await el.count()) || !(await el.isVisible())) continue;
              const box = await el.boundingBox();
              const apart = box.x >= rail.x + rail.width - 1 || box.x + box.width <= rail.x + 1;
              assert.ok(apart, `${at}: rail overlaps ${sel}`);
            }
            if (path.startsWith('/ar/')) {
              const width = await page.evaluate(() => document.documentElement.clientWidth);
              assert.ok(Math.abs(rail.x + rail.width - width) <= 1, `${at}: rail sits on the right`);
            }
          }
        });
      }
    },
  },
  {
    name: 'Header controls fit at every rail breakpoint',
    async run(browser) {
      for (const width of [600, 640, 800, 895, 896]) {
        await withPage(browser, { viewport: { width, height: 900 } }, async (page) => {
          for (const path of ['/start/', '/ar/start/']) {
            await page.goto(`${BASE}${path}`, { waitUntil: 'load' });
            const at = `${path} at ${width}px`;
            const headerControls = page.locator('header.header a:visible, header.header button:visible, header.header select:visible');
            for (const control of await headerControls.all()) {
              const box = await control.boundingBox();
              assert.ok(box.x >= -1 && box.x + box.width <= width + 1, `${at}: ${await control.evaluate((el) => el.outerHTML.slice(0, 160))} is clipped`);
            }
            const headerLang = page.locator('header.header starlight-lang-select select');
            const footerLang = page.locator('.wcb-footer starlight-lang-select select');
            if (width < 896) assert.ok(await footerLang.isVisible(), `${at}: language control remains available in the footer`);
            else assert.ok(await headerLang.isVisible(), `${at}: desktop language control is visible`);
          }
        });
      }
    },
  },
  {
    name: 'Print does not keep the rail offset',
    async run(browser) {
      await withPage(browser, { viewport: { width: 1280, height: 900 } }, async (page) => {
        await page.emulateMedia({ media: 'print' });
        for (const path of ['/start/', '/ar/start/']) {
          await page.goto(`${BASE}${path}`, { waitUntil: 'load' });
          const header = await page.locator('header.header').boundingBox();
          assert.ok(header.x >= -1 && header.x + header.width <= 1281, `${path}: printed header keeps the rail offset`);
          assert.equal(await page.locator('nav.wcb-nav').isVisible(), false, `${path}: menu is hidden in print`);
        }
      });
    },
  },
  {
    name: 'Bar on phones',
    async run(browser) {
      await withPage(browser, { viewport: { width: 320, height: 700 } }, async (page) => {
        for (const path of ['/start/', '/es/start/', '/ar/start/']) {
          await page.goto(`${BASE}${path}`, { waitUntil: 'load' });
          const bar = await page.locator('nav.wcb-nav').boundingBox();
          assert.ok(bar && Math.abs(bar.y + bar.height - 700) <= 1, `${path}: bar sits at the bottom`);
          const links = await page.locator('a.wcb-nav__link').evaluateAll((els) =>
            els.map((el) => {
              const label = el.querySelector('span');
              return {
                height: el.getBoundingClientRect().height,
                cut: label.scrollWidth > el.clientWidth || label.getClientRects().length > 1,
              };
            }),
          );
          assert.equal(links.length, 5);
          for (const l of links) assert.ok(l.height >= 48 && !l.cut, `${path}: ${JSON.stringify(l)}`);
          const spill = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          assert.ok(spill <= 0, `${path}: scrolls sideways by ${spill}px`);
        }
      });
    },
  },
  {
    name: 'Keyboard focus never lands behind the phone bar',
    async run(browser) {
      await withPage(browser, { viewport: { width: 375, height: 812 } }, async (page) => {
        for (const path of ['/', '/ar/', '/catalog/']) {
          await page.goto(`${BASE}${path}`, { waitUntil: 'load' });
          if (path === '/catalog/') await page.locator('.card-build').first().waitFor({ state: 'visible', timeout: 15000 });
          const hidden = [];
          for (let i = 0; i < 70; i++) {
            await page.keyboard.press('Tab');
            const name = await page.evaluate(() => {
              const el = document.activeElement;
              const bar = document.querySelector('nav.wcb-nav');
              if (!el || el === document.body || bar.contains(el)) return null;
              const box = el.getBoundingClientRect();
              return box.height > 0 && box.bottom > bar.getBoundingClientRect().top + 1 && box.height < 400
                ? (el.textContent || el.id || el.tagName).trim().slice(0, 40)
                : null;
            });
            if (name) hidden.push(name);
          }
          assert.deepEqual(hidden, [], `${path}: focused controls sit behind the bar`);
        }
      });
    },
  },
  {
    name: 'The build tray sits above the phone bar',
    async run(browser) {
      await withPage(browser, { viewport: { width: 375, height: 812 } }, async (page) => {
        await page.goto(`${BASE}/catalog/`, { waitUntil: 'load' });
        const add = page.locator('.card-build').first();
        await add.waitFor({ state: 'visible', timeout: 15000 });
        await add.click();
        const tray = await page.locator('.build-tray').boundingBox();
        const bar = await page.locator('nav.wcb-nav').boundingBox();
        assert.ok(tray.y + tray.height <= bar.y, `tray ends at ${tray.y + tray.height}, bar starts at ${bar.y}`);
      });
    },
  },
  {
    name: 'Build Studio labels the status of every swap option',
    async run(browser) {
      await withPage(browser, {}, async (page) => {
        await page.goto(`${BASE}/build/`, { waitUntil: 'load' });
        const step = page.locator('ol.steps li:nth-child(2) button:enabled');
        await step.waitFor({ timeout: 20000 });
        await step.click();
        await page.locator('details.swap').first().waitFor({ state: 'attached' });
        const options = page.locator('details.swap li');
        assert.ok((await options.count()) > 0, 'the blueprint offers alternatives');
        assert.equal(await page.locator('details.swap li .vbadge').count(), await options.count());
      });
    },
  },
  {
    name: 'Phone visitors can change language and theme, and sign in',
    async run(browser) {
      for (const width of [320, 375]) await withPage(browser, { viewport: { width, height: 700 } }, async (page) => {
        // The preview has no API, so answer as production does for a signed-out visitor.
        await page.route('**/api/auth/session', (r) => r.fulfill({ json: { authenticated: false } }));
        await page.route('**/api/auth/bluesky/status', (r) => r.fulfill({ json: { configured: true } }));
        for (const path of ['/', '/check/', '/catalog/']) {
          await page.goto(`${BASE}${path}`, { waitUntil: 'load' });
          const footer = page.locator('.wcb-footer');
          for (const sel of ['starlight-lang-select select', 'starlight-theme-select select']) {
            assert.ok(await footer.locator(sel).isVisible(), `${path}: ${sel}`);
          }
          await footer.locator('[data-acct] [data-toggle]').click();
          const go = footer.locator('[data-acct] [data-bsky] button[type="submit"]');
          await go.scrollIntoViewIfNeeded();
          const panel = await footer.locator('[data-acct] [data-form]').boundingBox();
          assert.ok(panel.x >= 0 && panel.x + panel.width <= width, `${path} at ${width}px: sign-in panel spills sideways`);
          const button = await go.boundingBox();
          assert.ok(button.x + button.width <= panel.x + panel.width, `${path} at ${width}px: Continue runs off the panel`);
          await go.click({ trial: true }); // fails if the bar covers it
        }
        await page.locator('.wcb-footer starlight-lang-select select').selectOption({ label: 'Español' });
        await page.waitForURL('**/es/catalog/');
      });
    },
  },
  {
    name: 'Menu works without JavaScript',
    async run(browser) {
      await withPage(browser, { javaScriptEnabled: false }, async (page) => {
        await page.goto(`${BASE}/`, { waitUntil: 'load' });
        await page.locator('a.wcb-nav__link[href="/build/"]').click();
        await page.waitForURL('**/build/');
      });
    },
  },
  // ---- Home ----
  {
    name: 'Home has one main action',
    async run(browser) {
      await withPage(browser, {}, async (page) => {
        for (const prefix of ['', '/es', '/ar']) {
          await page.goto(`${BASE}${prefix}/`, { waitUntil: 'load' });
          const hrefs = await page
            .locator('main .btn--primary, main .sl-link-button.primary')
            .evaluateAll((els) => els.map((el) => el.getAttribute('href')));
          assert.deepEqual(hrefs, [`${prefix}/build/`]);
          assert.equal(await page.locator('main h1').count(), 1, 'one page title');
        }
      });
    },
  },
  {
    name: 'Home says agentic development',
    async run(browser) {
      await withPage(browser, {}, async (page) => {
        for (const path of ['/', '/es/', '/ar/']) {
          await page.goto(`${BASE}${path}`, { waitUntil: 'load' });
          const html = await page.content();
          assert.doesNotMatch(html, /fabricat|fabricaci|تصنيع/i, path);
          if (path === '/') assert.match(html, /Open-source agentic development/);
        }
      });
    },
  },
  {
    name: 'Home keeps its substance, without JavaScript',
    async run(browser) {
      await withPage(browser, { javaScriptEnabled: false }, async (page) => {
        for (const path of ['/es/', '/ar/', '/']) {
          await page.goto(`${BASE}${path}`, { waitUntil: 'load' });
          const items = page.locator('main details');
          assert.equal(await items.count(), 4, `${path}: four sections to open`);
          for (const item of await items.all()) {
            await item.locator('summary').click();
            assert.ok(await item.locator('p').first().isVisible(), `${path}: opens`);
          }
        }
        const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ');
        for (const phrase of [
          'document evictions without exposing tenants',
          'gives the agent hands',
          'Mozilla Data Collective',
          'fork the whole project',
        ]) {
          assert.ok(text.includes(phrase), phrase);
        }
      });
    },
  },
  {
    name: 'Home fits a phone',
    async run(browser) {
      await withPage(browser, { viewport: { width: 320, height: 700 } }, async (page) => {
        for (const path of ['/', '/es/', '/ar/']) {
          await page.goto(`${BASE}${path}`, { waitUntil: 'load' });
          const spill = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
          assert.ok(spill <= 0, `${path}: scrolls sideways by ${spill}px`);
          // Nothing in the picture may be drawn outside its frame.
          const cut = await page.locator('.loop svg text').evaluateAll((els) => {
            const frame = els[0].ownerSVGElement.getBoundingClientRect();
            return els
              .filter((el) => {
                const r = el.getBoundingClientRect();
                return r.left < frame.left - 1 || r.right > frame.right + 1 || r.bottom > frame.bottom + 1;
              })
              .map((el) => el.textContent.trim());
          });
          assert.deepEqual(cut, [], `${path}: picture labels cut off`);
        }
      });
    },
  },
  {
    name: 'A missing page does not show the Home pitch',
    async run(browser) {
      await withPage(browser, {}, async (page) => {
        await page.goto(`${BASE}/404.html`, { waitUntil: 'load' });
        assert.equal(await page.locator('main h1').count(), 1);
        assert.equal(await page.locator('main .loop, main .eyebrow, main .reassure').count(), 0);
      });
    },
  },
  {
    name: 'Catalog entries keep a readable line length',
    async run(browser) {
      await withPage(browser, { viewport: { width: 1920, height: 900 } }, async (page) => {
        for (const path of ['/catalog/atproto-api/', '/ar/catalog/atproto-api/']) {
          await page.goto(`${BASE}${path}`, { waitUntil: 'load' });
          const box = await page.locator('main .sl-markdown-content').boundingBox();
          assert.ok(box.width <= 45 * 16 + 1, `${path}: text is ${Math.round(box.width)}px wide`);
        }
      });
    },
  },
  {
    name: 'Home offers a plan import only when the import screen is there',
    async run(browser) {
      await withPage(browser, {}, async (page) => {
        await page.goto(`${BASE}/build/`, { waitUntil: 'load' });
        const screen = await page.locator('#handoff-head').count();
        await page.goto(`${BASE}/`, { waitUntil: 'load' });
        assert.equal(await page.locator('main a[href$="#handoff-head"]').count(), screen);
      });
    },
  },
  {
    name: 'Every menu item is in reach on a phone held sideways',
    async run(browser) {
      await withPage(browser, { viewport: { width: 844, height: 340 } }, async (page) => {
        for (const path of ['/', '/ar/']) {
          await page.goto(`${BASE}${path}`, { waitUntil: 'load' });
          for (const link of await page.locator('a.wcb-nav__link').all()) {
            const box = await link.boundingBox();
            assert.ok(box.y >= 0 && box.y + box.height <= 340, `${path}: ${(await link.innerText()).trim()} ends at ${Math.round(box.y + box.height)}px`);
            assert.ok(box.height >= 48, `${path}: ${box.height}px tall`);
          }
        }
      });
    },
  },
  {
    name: 'The sidebar shows only the current destination',
    async run(browser) {
      await withPage(browser, { viewport: { width: 1280, height: 900 } }, async (page) => {
        await page.goto(`${BASE}/catalog/`, { waitUntil: 'load' });
        assert.equal(await page.locator('.sidebar-content').count(), 0, '/catalog/ has no sidebar');
        await page.goto(`${BASE}/build/`, { waitUntil: 'load' });
        const hrefs = await page.locator('.sidebar-content a').evaluateAll((els) => els.map((el) => el.getAttribute('href')));
        assert.ok(hrefs.length > 1, '/build/ lists its pages');
        assert.deepEqual(hrefs.filter((h) => /^\/(start|learn|pie|catalog|check|policies|method)\//.test(h)), []);
        assert.equal(await page.locator('.pagination-links a').count(), 0, '/build/ has no previous/next');
      });
    },
  },
  {
    name: 'Keyboard focus shows on the dark band',
    async run(browser) {
      for (const colorScheme of ['light', 'dark']) await withPage(browser, { colorScheme }, async (page) => {
        await page.goto(`${BASE}/`, { waitUntil: 'load' });
        await page.locator('.starts a').first().focus();
        await page.keyboard.press('Shift+Tab');
        const [ring, band] = await page.evaluate(() => [
          getComputedStyle(document.activeElement).outlineColor,
          getComputedStyle(document.activeElement.closest('.band')).backgroundColor,
        ]);
        const light = (rgb) => {
          const [r, g, b] = rgb.match(/[\d.]+/g).map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
          return 0.2126 * r + 0.7152 * g + 0.0722 * b;
        };
        const [hi, lo] = [light(ring), light(band)].sort((a, b) => b - a);
        const ratio = (hi + 0.05) / (lo + 0.05);
        assert.ok(ratio >= 3, `${colorScheme}: focus ring contrast is ${ratio.toFixed(2)}`);
      });
    },
  },
  {
    // The footer sits inside the article area, so rewriting its labels on load
    // makes the browser restyle the whole article (about 200 ms on a slow phone).
    name: 'Sign-in labels arrive in the right language and are not rewritten',
    async run(browser) {
      await withPage(browser, {}, async (page) => {
        await page.addInitScript(() => {
          window.rewrites = 0;
          new MutationObserver((list) => {
            // Replaced text removes a node; the page arriving only ever adds them.
            for (const m of list) if (m.removedNodes.length && m.target.closest?.('.wcb-footer [data-acct]')) window.rewrites += 1;
          }).observe(document, { subtree: true, childList: true });
        });
        for (const [path, label] of [['/start/', 'Sign in'], ['/es/start/', 'Entrar'], ['/ar/start/', 'تسجيل الدخول']]) {
          const html = await (await page.goto(`${BASE}${path}`, { waitUntil: 'networkidle' })).text();
          assert.equal(html.match(/data-toggle[^>]*>([^<]*)</)?.[1].trim(), label, `${path}: label in the page itself`);
          assert.equal(await page.evaluate(() => window.rewrites), 0, `${path}: labels rewritten on load`);
        }
      });
    },
  },
];

const server = spawn(process.execPath, ['node_modules/astro/bin/astro.mjs', 'preview', '--port', String(PORT)], { stdio: 'ignore', detached: false });
let exitCode = 0;
try {
  if (!(await waitForServer(`${BASE}/`))) {
    console.error('preview server did not start');
    process.exit(1);
  }
  const executablePath = findChromium();
  const browser = await chromium.launch(executablePath ? { executablePath } : {});
  try {
    for (const test of TESTS) {
      try {
        await test.run(browser);
        console.log(`✓ ${test.name}`);
      } catch (err) {
        exitCode = 1;
        console.log(`✗ ${test.name}`);
        console.log(`    ${err instanceof Error ? err.message : String(err)}`);
      }
    }
  } finally {
    await browser.close();
  }
} finally {
  server.kill();
}

console.log(exitCode === 0 ? '\nE2E: all island behaviors pass.' : '\nE2E: failures found.');
process.exit(exitCode);
