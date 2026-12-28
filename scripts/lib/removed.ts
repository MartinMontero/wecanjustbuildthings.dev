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
];

export function isRemoved(row: { name: string; ecosystem: string }): boolean {
  return REMOVED.some((r) => r.ecosystem === row.ecosystem && r.name === row.name.toLowerCase());
}
