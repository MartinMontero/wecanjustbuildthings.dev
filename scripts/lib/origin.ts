import { matchGitHubOwner } from '../../enforcement/matcher.ts';
import type { ExcludedOrg } from '../../enforcement/types.ts';

/**
 * Open libraries first made by an excluded company. Named one by one, because a
 * repository can move: React and Metro left Meta's GitHub account for `react`, and
 * the policy still promises a label on them (src/content/docs/policies/index.mdx).
 */
const MADE_BY: Record<string, string> = Object.fromEntries(
  [
    'react',
    'react-dom',
    'react-native',
    'metro-config',
    'eslint-plugin-react-hooks',
    'lexical',
    '@lexical/clipboard',
    '@lexical/hashtag',
    '@lexical/link',
    '@lexical/react',
    '@lexical/selection',
    '@lexical/utils',
  ].map((name) => [`js:${name}`, 'meta']),
);

/** The excluded company that made this, by name first and then by who owns its repository. */
export function originOf(
  row: { name: string; ecosystem: string },
  owner: string | undefined,
  orgs: ExcludedOrg[],
): string | undefined {
  const key = `${row.ecosystem}:${row.name.toLowerCase()}`;
  return (Object.hasOwn(MADE_BY, key) ? MADE_BY[key] : undefined) ?? (owner && matchGitHubOwner(owner, orgs)?.org_key) ?? undefined;
}
