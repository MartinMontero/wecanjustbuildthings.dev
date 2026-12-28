import type { APIRoute } from 'astro';
import { basename, join } from 'node:path';
import { readFileSync } from 'node:fs';
import { loadExcludedOrgs } from '../../enforcement/config.ts';
import { collectDocEntries } from '../../enforcement/frontmatter.ts';
import type { DependencyRecord } from '../../enforcement/dependency-check.ts';
import type { Ecosystem } from '../../enforcement/types.ts';
import { buildCheckIndex } from '../lib/check-verdict.ts';

/** What Check knows about each package's own dependencies, built from the saved record. */
export const GET: APIRoute = () => {
  const root = process.cwd();
  const saved = JSON.parse(readFileSync(join(root, 'data/catalog-dependencies.json'), 'utf8')) as {
    tools: Record<string, DependencyRecord>;
    packages: Record<string, DependencyRecord>;
  };
  const items: Parameters<typeof buildCheckIndex>[0] = [];
  for (const e of collectDocEntries(join(root, 'src/content/docs/catalog')).entries) {
    const record = saved.tools[basename(e.file).replace(/\.mdx?$/, '')];
    if (record) items.push({ ecosystem: e.frontmatter.ecosystem as Ecosystem, record, origin: e.frontmatter.origin_advisory as string | undefined });
  }
  for (const [key, record] of Object.entries(saved.packages)) {
    items.push({ ecosystem: key.slice(0, key.indexOf(':')) as Ecosystem, record });
  }
  return new Response(JSON.stringify(buildCheckIndex(items, loadExcludedOrgs(join(root, 'enforcement/excluded-organizations.yaml')))), {
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
  });
};
