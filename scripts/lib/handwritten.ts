import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Ecosystem } from '../../enforcement/types.ts';
import { baseSlug } from '../slugify.ts';

/** The generator ends every page with this. A page without it was written by a person. */
export const GENERATED_LINE = 'This entry was screened against the [exclusion policy](/policies/)';

export interface HandwrittenPage {
  name?: string;
  ecosystem?: string;
}

/**
 * Catalog pages a person wrote, by page name in lower case: Windows and macOS treat
 * Zod.mdx and zod.mdx as one file. The generator must never touch them.
 */
export function handwrittenPages(...dirs: string[]): Map<string, HandwrittenPage> {
  const pages = new Map<string, HandwrittenPage>();
  for (const dir of new Set(dirs)) {
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir)) {
      if (!/\.mdx$/i.test(file)) continue;
      const text = readFileSync(join(dir, file), 'utf8');
      if (text.includes(GENERATED_LINE)) continue;
      const field = (key: string) => new RegExp(`^${key}: *["']?([^"'\\r\\n]+)`, 'm').exec(text)?.[1]?.trim();
      pages.set(file.slice(0, -'.mdx'.length).toLowerCase(), { name: field('dependency_name'), ecosystem: field('ecosystem') });
    }
  }
  return pages;
}

/** PyPI ignores case and treats - _ . alike. Elsewhere foo-bar and foo_bar are two packages. */
const sameName = (a: string, b: string, ecosystem: Ecosystem) => {
  const plain = (n: string) => (ecosystem === 'py' ? n.toLowerCase().replace(/[-_.]+/g, '-') : n.toLowerCase());
  return plain(a) === plain(b);
};

/** The page is about this very package, not another that happens to share its address. */
export function isHandwritten(row: { name: string; ecosystem: Ecosystem }, pages: Map<string, HandwrittenPage>): boolean {
  const page = pages.get(baseSlug(row.name, row.ecosystem));
  return page?.ecosystem === row.ecosystem && (!page.name || sameName(page.name, row.name, row.ecosystem));
}

/** The last guard before a write: whatever went wrong earlier, a person's page is not replaced. */
export function assertGenerated(path: string): void {
  if (existsSync(path) && !readFileSync(path, 'utf8').includes(GENERATED_LINE)) {
    throw new Error(`${path} was written by a person; not replaced`);
  }
}
