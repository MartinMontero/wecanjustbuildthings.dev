import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Ecosystem } from '../../enforcement/types.ts';
import { baseSlug } from '../slugify.ts';

/** The generator ends every page with this. A page without it was written by a person. */
export const GENERATED_LINE = 'This entry was screened against the [exclusion policy](/policies/)';

/** Catalog pages a person wrote, as page name → ecosystem. The generator must never touch them. */
export function handwrittenPages(dir: string): Map<string, string | undefined> {
  const pages = new Map<string, string | undefined>();
  if (!existsSync(dir)) return pages;
  for (const file of readdirSync(dir)) {
    if (!file.endsWith('.mdx')) continue;
    const text = readFileSync(join(dir, file), 'utf8');
    if (text.includes(GENERATED_LINE)) continue;
    pages.set(file.slice(0, -'.mdx'.length), /^ecosystem: *["']?([^"'\s]+)/m.exec(text)?.[1]);
  }
  return pages;
}

/** The page is about this very package, not another that happens to share its name. */
export function isHandwritten(row: { name: string; ecosystem: Ecosystem }, pages: Map<string, string | undefined>): boolean {
  return pages.get(baseSlug(row.name, row.ecosystem)) === row.ecosystem;
}
