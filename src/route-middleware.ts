/**
 * Shows each page only the part of the sidebar that belongs to its destination
 * (see src/lib/nav-sections.ts). The sidebar in astro.config.mjs stays the one
 * full list, so page order and labels live in a single place.
 */
import { defineRouteMiddleware } from '@astrojs/starlight/route-data';
import { sectionOf, trimSidebar } from './lib/nav-sections.ts';

export const onRequest = defineRouteMiddleware((context) => {
  const route = context.locals.starlightRoute;
  const section = sectionOf(context.url.pathname);
  route.sidebar = trimSidebar(route.sidebar, section);
  if (route.sidebar.length === 0) route.hasSidebar = false;
  // Previous/next follow the reading order, which only Learn has.
  if (section !== 'learn') route.pagination = { prev: undefined, next: undefined };
});
