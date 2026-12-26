/**
 * The five destinations of the site menu, and which one every page belongs to.
 * Pure and framework-free: the menu component and the Starlight route
 * middleware both read it, so they can never disagree.
 */
export type Lang = 'en' | 'es' | 'ar';
export type Section = 'start' | 'learn' | 'catalog' | 'check' | 'build';

/** The part of a Starlight sidebar entry this module needs. */
export type SidebarItem =
  | { type: 'link'; href: string }
  | { type: 'group'; entries: SidebarItem[] };

export const SECTIONS: readonly Section[] = ['start', 'learn', 'catalog', 'check', 'build'];

/** Learn has no page of its own: it opens the orientation page. */
const HOME_PATH: Record<Section, string> = {
  start: '/',
  learn: '/start/',
  catalog: '/catalog/',
  check: '/check/',
  build: '/build/',
};

function split(pathname: string): { lang: Lang; segments: string[] } {
  const segments = pathname.split('/').filter(Boolean);
  const first = segments[0];
  if (first === 'es' || first === 'ar') return { lang: first, segments: segments.slice(1) };
  return { lang: 'en', segments };
}

export function langOf(pathname: string): Lang {
  return split(pathname).lang;
}

/** `null` only for the 404 page, which belongs nowhere. */
export function sectionOf(pathname: string): Section | null {
  const first = split(pathname).segments[0];
  if (first === undefined) return 'start';
  if (first === '404' || first === '404.html') return null;
  if (first === 'catalog' || first === 'check' || first === 'build') return first;
  return 'learn';
}

export function sectionHref(section: Section, lang: Lang): string {
  return (lang === 'en' ? '' : `/${lang}`) + HOME_PATH[section];
}

/**
 * Keep only the entries that belong to the current destination. Only Learn and
 * Build hold more than one page, so every other destination gets no second menu.
 */
export function trimSidebar<T extends SidebarItem>(entries: T[], section: Section | null): T[] {
  if (section !== 'learn' && section !== 'build') return [];
  return entries.flatMap((entry): T[] => {
    if (entry.type === 'link') return sectionOf(entry.href) === section ? [entry] : [];
    const kept = trimSidebar(entry.entries, section);
    return kept.length > 0 ? [{ ...entry, entries: kept }] : [];
  });
}
