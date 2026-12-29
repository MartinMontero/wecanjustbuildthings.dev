/**
 * Records what every catalog tool depends on, in data/catalog-dependencies.json.
 * `npm run enforce` reads that file, so the check itself never needs the network.
 *
 *   npm run deps:refresh              refresh every tool
 *   npm run deps:refresh -- <slug>    refresh only these tools
 *   npm run deps:refresh -- packages  refresh only the extra packages below
 *
 * Sources, in order: deps.dev (the full tree for npm, PyPI and crates.io), the
 * tool's own package registry, then the dependency files in its repository.
 * Only public package and repository names are sent.
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { collectDocEntries } from '../enforcement/frontmatter.ts';
import { pep508Name } from '../enforcement/layer1-direct/parsers/py.ts';
import { REPO_FILES, fromFiles, requiredPackages } from './lib/required-packages.ts';
import type { DependencyRecord } from '../enforcement/dependency-check.ts';
import type { Ecosystem } from '../enforcement/types.ts';

/** Set by hand where the catalog's display name is not the package's name. */
const PACKAGE: Record<string, string> = { haystack: 'haystack-ai', mem0: 'mem0ai' };
const OUT = 'data/catalog-dependencies.json';
const TOOL_TYPES = new Set(['tool', 'framework', 'library', 'service', 'protocol']);
const DEPS_DEV: Partial<Record<Ecosystem, string>> = { js: 'npm', py: 'pypi', rust: 'cargo' };
const enc = encodeURIComponent;
const TODAY = new Date().toISOString().slice(0, 10);

interface Tool { slug: string; name: string; ecosystem: Ecosystem; repo: string; exact: boolean }
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = any;

/** hex.pm limits how fast it can be asked, so its requests go one at a time. */
let hexTurn: Promise<unknown> = Promise.resolve();
function getHex(path: string): Promise<Json | null> {
  const mine = hexTurn.then(() => get(`https://hex.pm/api/packages/${path}`));
  hexTurn = mine.catch(() => null);
  return mine;
}

/** null means "the source says there is no such thing"; a failure throws. */
async function get(url: string, as: 'json' | 'text' = 'json'): Promise<Json | null> {
  let last: unknown;
  for (let i = 0; i < 4; i += 1) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'wecanjustbuildthings/1.0 (+https://wecanjustbuildthings.dev)' }, signal: AbortSignal.timeout(20000) });
      if (res.ok) return await (as === 'json' ? res.json() : res.text());
      if (res.status === 404 || res.status === 410 || res.status === 400) return null;
      last = new Error(`${res.status} ${url}`);
      if (res.status === 429) await new Promise((r) => setTimeout(r, 1000 * Math.min(Number(res.headers.get('retry-after')) || 10, 60)));
    } catch (err) {
      last = err;
    }
    await new Promise((r) => setTimeout(r, 800 * 2 ** i));
  }
  throw last;
}

const sorted = (names: string[]) => [...new Set(names)].sort();
const ownerRepo = (url: string) => url.match(/github\.com\/([^/]+)\/([^/#?]+)/i)?.slice(1).map((s) => s.toLowerCase().replace(/\.git$/, ''));

/** AI-tool entries carry a display name, so the package must point back at the same repository. */
function sameProject(tool: Tool, links: string): boolean {
  if (tool.exact) return true;
  const own = ownerRepo(tool.repo);
  return !!own && links.toLowerCase().includes(`github.com/${own[0]}/${own[1]}`);
}

async function fromDepsDev(t: Tool): Promise<DependencyRecord | null> {
  const system = DEPS_DEV[t.ecosystem];
  if (!system) return null;
  const name = system === 'pypi' ? t.name.toLowerCase().replace(/[-_.]+/g, '-') : t.name;
  const base = `https://api.deps.dev/v3/systems/${system}/packages/${enc(name)}`;
  const version = (await get(base))?.versions?.find((v: Json) => v.isDefault)?.versionKey.version as string | undefined;
  if (!version) return null;
  const at = `${base}/versions/${enc(version)}`;
  const [info, graph] = await Promise.all([get(at), get(`${at}:dependencies`)]);
  if (!graph?.nodes || graph.error) return null;
  if (!sameProject(t, JSON.stringify(info?.links ?? []))) return null;
  return { package: name, version, depth: 'all', requires: sorted(graph.nodes.slice(1).map((n: Json) => n.versionKey.name)) };
}

async function fromRegistry(t: Tool): Promise<DependencyRecord | null> {
  const n = t.name;
  const direct = (version: string | undefined, names: string[]): DependencyRecord => ({ package: n, version, depth: 'direct', requires: sorted(names) });
  switch (t.ecosystem) {
    case 'js': {
      if (/\s/.test(n)) return null; // a display name, not a package name
      const v = await get(`https://registry.npmjs.org/${n.replace('/', '%2F')}/latest`);
      if (!v || !sameProject(t, JSON.stringify(v.repository ?? ''))) return null;
      const peers = Object.keys(v.peerDependencies ?? {}).filter((p) => !v.peerDependenciesMeta?.[p]?.optional);
      // npm lists optional packages under `dependencies` too; those are not required.
      const required = Object.keys(v.dependencies ?? {}).filter((d) => !v.optionalDependencies?.[d]);
      return direct(v.version, [...required, ...peers]);
    }
    case 'py': {
      const v = (await get(`https://pypi.org/pypi/${enc(n)}/json`))?.info;
      if (!v || !sameProject(t, JSON.stringify([v.home_page, v.project_urls]))) return null;
      return direct(v.version, (v.requires_dist ?? []).filter((r: string) => !/extra\s*==/.test(r)).map((r: string) => pep508Name(r)).filter(Boolean));
    }
    case 'rust': {
      const c = (await get(`https://crates.io/api/v1/crates/${enc(n)}`))?.crate;
      if (!c || !sameProject(t, c.repository ?? '')) return null;
      const d = await get(`https://crates.io/api/v1/crates/${enc(n)}/${c.max_stable_version ?? c.max_version}/dependencies`);
      return d && direct(c.max_stable_version ?? c.max_version, d.dependencies.filter((x: Json) => x.kind !== 'dev' && !x.optional).map((x: Json) => x.crate_id));
    }
    case 'go': {
      const path = n.replace(/[A-Z]/g, (c) => `!${c.toLowerCase()}`);
      const v = await get(`https://proxy.golang.org/${path}/@latest`);
      const mod = v && (await get(`https://proxy.golang.org/${path}/@v/${v.Version}.mod`, 'text'));
      return mod ? direct(v.Version, requiredPackages('go.mod', mod)) : null;
    }
    case 'elixir': {
      const p = await getHex(enc(n));
      const version = p?.latest_stable_version ?? p?.latest_version;
      const r = version && (await getHex(`${enc(n)}/releases/${version}`));
      return r ? direct(version, Object.entries(r.requirements ?? {}).filter(([, q]) => !(q as Json).optional).map(([k]) => k)) : null;
    }
    case 'dart': {
      const v = (await get(`https://pub.dev/api/packages/${enc(n)}`))?.latest;
      return v ? direct(v.version, Object.keys(v.pubspec.dependencies ?? {})) : null;
    }
    case 'ruby': {
      const v = await get(`https://rubygems.org/api/v1/gems/${enc(n)}.json`);
      return v ? direct(v.version, v.dependencies.runtime.map((d: Json) => d.name)) : null;
    }
    default:
      return null;
  }
}

async function fromRepository(t: Tool): Promise<DependencyRecord | null> {
  const own = ownerRepo(t.repo);
  if (!own) return null;
  const texts = await Promise.all(REPO_FILES.map(([file]) => get(`https://raw.githubusercontent.com/${own[0]}/${own[1]}/HEAD/${file}`, 'text')));
  const found = REPO_FILES.flatMap(([file, ecosystem], i) => (texts[i] === null ? [] : [{ file, ecosystem, text: texts[i] as string }]));
  return found.length > 0 ? fromFiles(`${own[0]}/${own[1]}`, t.ecosystem, found) : null;
}

async function record(t: Tool): Promise<DependencyRecord> {
  for (const source of [fromDepsDev, fromRegistry, fromRepository]) {
    const r = await source(t);
    if (r) return { ...r, checked: TODAY };
  }
  return { package: t.name, checked: TODAY, depth: 'none', requires: [], why: 'no package or dependency file found for this project' };
}

/**
 * Packages that are not in the catalog but that people paste into Check: the ones
 * published by tools we removed, and common add-ons for reaching a model. Being
 * listed here says nothing about them; the answer comes from what they require.
 */
const EXTRA_PACKAGES: Array<[Ecosystem, string]> = [
  ...[
    'agent-framework', 'agentops', 'agentscope', 'agentverse', 'aider-chat', 'autogen-agentchat', 'autogen-ext', 'babyagi', 'browser-use', 'camel-ai', 'chatdev', 'cognee', 'composio', 'crewai', 'deepeval', 'dspy', 'google-adk',
    'gpt-engineer', 'gpt-pilot', 'gptme', 'graphiti-core', 'graphrag', 'guardrails-ai', 'haystack-ai', 'inspect-ai', 'instructor', 'invariant-ai', 'khoj',
    'langchain', 'langchain-anthropic', 'langchain-core', 'langchain-openai', 'langflow', 'litellm', 'llama-index', 'llama-index-llms-openai',
    'llmling-agent', 'mcp-agent', 'mem0ai', 'metagpt', 'nemoguardrails', 'openai-agents', 'openhands-ai', 'opik', 'pipecat-ai', 'praisonai', 'preloop', 'pydantic-ai', 'ra-aid', 'ragas',
    'repoagent', 'self-operating-computer', 'semantic-kernel', 'strands-agents', 'swarms', 'vocode', 'weave',
  ].map((n): [Ecosystem, string] => ['py', n]),
  ...['@ai-sdk/openai', '@elizaos/core', '@langchain/core', '@langchain/openai', '@livekit/agents', '@mastra/core', '@qwen-code/qwen-code', 'agenticsjs', 'ai', 'cline', 'langchain', 'langfuse', 'llamaindex', 'mem0ai', 'n8n', 'opencode-ai', 'promptfoo'].map((n): [Ecosystem, string] => ['js', n]),
  ...['github.com/charmbracelet/crush', 'github.com/github/gh-aw', 'github.com/mudler/LocalAI'].map((n): [Ecosystem, string] => ['go', n]),
];

async function main(): Promise<void> {
  const only = new Set(process.argv.slice(2));
  const { entries, errors } = collectDocEntries('src/content/docs/catalog');
  if (errors.length > 0) throw new Error(`unreadable catalog entries: ${errors.map((e) => e.file).join(', ')}`);
  const tools: Tool[] = entries
    .filter((e) => TOOL_TYPES.has(String(e.frontmatter.entry_type)))
    .map((e) => ({ e, slug: e.file.replace(/^.*[\\/]/, '').replace(/\.mdx?$/, '') }))
    .map(({ e, slug }) => ({
      slug,
      name: PACKAGE[slug] ?? String(e.frontmatter.dependency_name), ecosystem: e.frontmatter.ecosystem as Ecosystem,
      repo: String(e.frontmatter.repo_url ?? ''), exact: !!e.frontmatter.registry_url || slug in PACKAGE,
    }));
  for (const [ecosystem, name] of EXTRA_PACKAGES) tools.push({ slug: `${ecosystem}:${name}`, name, ecosystem, repo: '', exact: true });
  const saved = existsSync(OUT) ? (JSON.parse(readFileSync(OUT, 'utf8')) as { generated?: string; tools: Record<string, DependencyRecord>; packages?: Record<string, DependencyRecord> }) : { tools: {} };
  const old: Record<string, DependencyRecord> = { ...saved.tools, ...saved.packages };
  const next: Record<string, DependencyRecord> = {};
  const failed: string[] = [];
  const queue = [...tools];
  await Promise.all(Array.from({ length: 24 }, async () => {
    for (let t = queue.shift(); t; t = queue.shift()) {
      if (only.size > 0 && !only.has(t.slug) && !(only.has('packages') && t.slug.includes(':'))) {
        if (old[t.slug]) next[t.slug] = old[t.slug]!;
        continue;
      }
      try {
        next[t.slug] = await record(t);
      } catch (err) {
        // A network failure is not an answer: keep the last known record, and say so.
        failed.push(`${t.slug}: ${(err as Error).message}`);
        if (old[t.slug]) next[t.slug] = old[t.slug]!;
      }
    }
  }));
  const block = (keep: (slug: string) => boolean) =>
    Object.keys(next).filter(keep).sort().map((k) => `    ${JSON.stringify(k)}: ${JSON.stringify(next[k])}`).join(',\n');
  const isPackage = (slug: string) => slug.includes(':');
  // The file's own date moves only when every record was read today. Each record has its own.
  const generated = only.size === 0 && failed.length === 0 ? TODAY : (saved.generated ?? null);
  writeFileSync(
    OUT,
    `{\n  "generated": ${JSON.stringify(generated)},\n  "tools": {\n${block((k) => !isPackage(k))}\n  },\n  "packages": {\n${block(isPackage)}\n  }\n}\n`,
  );
  const by = Object.values(next).reduce<Record<string, number>>((a, r) => ({ ...a, [r.depth]: (a[r.depth] ?? 0) + 1 }), {});
  console.log(`wrote ${OUT}: ${Object.keys(next).length} of ${tools.length} tools and packages`, by);
  if (failed.length > 0) {
    console.error(`could not refresh ${failed.length}:\n  ${failed.join('\n  ')}`);
    process.exit(1);
  }
}

await main();
