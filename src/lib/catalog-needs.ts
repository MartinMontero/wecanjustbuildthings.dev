/**
 * catalog-needs.ts — what a project must do, and the catalog tools that do it.
 *
 * The Catalog opens on these nine needs, and Build picks its pieces from the same
 * categories, so the two pages cannot disagree. Pure: no DOM, no network.
 */
import { hasDescription } from './catalog-filter.ts';

/** The category each need draws on. Build Studio uses the same names. */
export const NEED_CATEGORY = {
  app: 'Frameworks & Libraries',
  identity: 'Auth Identity & Keys',
  privacy: 'Security & Privacy',
  storage: 'Databases & Storage',
  payments: 'Bitcoin & Lightning',
  hosting: 'Hosting Infra & Deploy',
  ai: 'AI & Agents',
} as const;

export const NEEDS = ['app', 'identity', 'privacy', 'storage', 'payments', 'hosting', 'network', 'ai', 'data'] as const;
export type NeedId = (typeof NEEDS)[number];
export const isNeed = (v: string | null): v is NeedId => (NEEDS as readonly string[]).includes(v ?? '');

export interface NeedItem {
  name: string;
  kind: string;
  ecosystem: string;
  category: string;
  protocols: string[];
  verification: string;
  advisory: string | null;
  uses: number;
  desc: string;
}

function belongs(need: NeedId, it: NeedItem): boolean {
  if (need === 'data') return it.kind === 'dataset';
  if (it.kind === 'dataset') return false;
  return need === 'network' ? it.protocols.includes('atproto') : it.category === NEED_CATEGORY[need];
}

/** Origin-flagged tools come last; before them, verified ones lead. */
const rank = (it: NeedItem) => (it.advisory ? 2 : 0) + (it.verification === 'verified' ? 0 : 1);

/**
 * The tools to suggest for a need, best first. Leaves out anything blocked, anything
 * its makers have discontinued, and anything with no description, since a builder
 * could not tell what it is for. Search still finds all of those.
 */
export function toolsForNeed<T extends NeedItem>(need: NeedId, items: readonly T[]): T[] {
  return items
    .filter((it) => belongs(need, it) && it.verification !== 'blocked' && hasDescription(it) && !/^discontinued\b/i.test(it.desc))
    .sort((a, b) => rank(a) - rank(b) || b.uses - a.uses || a.name.localeCompare(b.name));
}
