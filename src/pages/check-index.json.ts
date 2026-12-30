import type { APIRoute } from 'astro';
import type { Ecosystem } from '../../enforcement/types.ts';
import { buildCheckIndex } from '../lib/check-verdict.ts';
import { siteLockdowns, slugOf } from '../lib/site-lockdowns.ts';

/** What Check knows about each package's own dependencies, built from the saved record. */
export const GET: APIRoute = () => {
  const { catalog, orgs, saved, recipeOf } = siteLockdowns();
  const items: Parameters<typeof buildCheckIndex>[0] = [];
  for (const e of catalog) {
    const record = saved.tools[slugOf(e.file)], ecosystem = e.frontmatter.ecosystem as Ecosystem;
    if (record) items.push({ ecosystem, record, recipe: recipeOf(record, ecosystem) ?? undefined, origin: e.frontmatter.origin_advisory as string | undefined });
  }
  for (const [key, record] of Object.entries(saved.packages)) {
    const ecosystem = key.slice(0, key.indexOf(':')) as Ecosystem;
    items.push({ ecosystem, record, recipe: recipeOf(record, ecosystem) ?? undefined });
  }
  return new Response(JSON.stringify(buildCheckIndex(items, orgs)), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
