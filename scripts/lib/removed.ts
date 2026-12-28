/**
 * Tools taken out of the catalog on purpose. The import reads a fixed audit list
 * (data/aos-dependency-audit.csv) that still names them, so without this a full
 * rebuild would quietly put them back.
 */
export interface RemovedEntry {
  name: string;
  ecosystem: string;
  reason: string;
  removed: string;
}

export const REMOVED: RemovedEntry[] = [
  {
    name: 'rocksdb',
    ecosystem: 'rust',
    reason: "A Rust wrapper that bundles RocksDB, Meta's own database (github.com/meta/rocksdb).",
    removed: '2026-12-28',
  },
  {
    name: 'zstd',
    ecosystem: 'rust',
    reason: "A Rust wrapper that bundles Zstandard, Meta's own compression library (github.com/meta/zstd).",
    removed: '2026-12-28',
  },
  {
    name: 'zstandard',
    ecosystem: 'py',
    reason: "A Python wrapper that bundles Zstandard, Meta's own compression library (github.com/meta/zstd).",
    removed: '2026-12-28',
  },
  {
    name: 'Quivr',
    ecosystem: 'py',
    reason: "Pulls in `facebookgo/clock`, a code library made by Meta (github.com/facebookarchive/clock).",
    removed: '2026-12-28',
  },
  // Each of these requires OpenAI's own `openai` package (checked on PyPI, 2026-12-28).
  ...[
    'agentscope',
    'agentverse',
    'babyagi',
    'camel-ai',
    'cognee',
    'composio',
    'crewai',
    'deepeval',
    'gpt-engineer',
    'gptme',
    'khoj',
    'metagpt',
    'opik',
    'preloop',
    'ragas',
    'vocode',
  ].map((name) => ({ name, ecosystem: 'py', reason: "Requires OpenAI's own code library to run.", removed: '2026-12-28' })),
  // Found by the dependency check the same day, each in the tool's own package or repository.
  ...(
    [
      ["AgenticsJS", 'js'],
      ["Aider", 'py'],
      ["browser-use", 'py'],
      ["ChatDev", 'py'],
      ["continual-harness", 'py'],
      ["Devika", 'py'],
      ["GitHub Agentic Workflows (gh-aw)", 'go'],
      ["GPT Pilot", 'py'],
      ["Graphiti (Zep)", 'py'],
      ["GraphRAG", 'py'],
      ["Guardrails AI", 'py'],
      ["Haystack", 'py'],
      ["Invariant", 'py'],
      ["LLMling-Agent", 'py'],
      ["LocalAI", 'go'],
      ["Mem0", 'py'],
      ["OmniParser", 'py'],
      ["Pipecat", 'py'],
      ["Promptfoo", 'js'],
      ["RA.Aid", 'py'],
      ["RepoAgent", 'py'],
      ["Self-Operating Computer", 'py'],
      ["SuperAGI", 'py'],
    ] as const
  ).map(([name, ecosystem]) => ({ name, ecosystem, reason: "Requires OpenAI's own code library to run.", removed: '2026-12-28' })),
];

/** "Browser Use", "browser_use" and "browser-use" are the same tool. */
const key = (name: string) => name.toLowerCase().replace(/[\s._-]+/g, '-');

export function isRemoved(row: { name: string; ecosystem: string }): boolean {
  return REMOVED.some((r) => r.ecosystem === row.ecosystem && key(r.name) === key(row.name));
}
