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
    name: 'Void',
    ecosystem: 'js',
    reason: "Rebuilt in 2026 with OpenAI's Codex as one of its parts.",
    removed: '2026-12-28',
  },
  {
    name: 'Quivr',
    ecosystem: 'py',
    reason: "Pulls in `facebookgo/clock`, a code library made by Meta (github.com/facebookarchive/clock).",
    removed: '2026-12-28',
  },
  {
    name: 'LLM Guard',
    ecosystem: 'py',
    reason: "Requires `tiktoken`, OpenAI's word counter, and has no lockdown recipe yet.",
    removed: '2026-12-29',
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
  // To bring one back: write its lockdown recipe, test it, and add the test to data/tool-tests.json.
  ...(
    [
      ["AgenticsJS", 'js'],
      ["Aider", 'py'],
      ["ChatDev", 'py'],
      ["continual-harness", 'py'],
      ["Devika", 'py'],
      ["GitHub Agentic Workflows (gh-aw)", 'go'],
      ["GPT Pilot", 'py'],
      ["Graphiti (Zep)", 'py'],
      ["GraphRAG", 'py'],
      ["Guardrails AI", 'py'],
      ["Invariant", 'py'],
      ["LLMling-Agent", 'py'],
      ["LocalAI", 'go'],
      ["OmniParser", 'py'],
      ["Pipecat", 'py'],
      ["Promptfoo", 'js'],
      ["RA.Aid", 'py'],
      ["RepoAgent", 'py'],
      ["Self-Operating Computer", 'py'],
      ["SuperAGI", 'py'],
    ] as const
  ).map(([name, ecosystem]) => ({ name, ecosystem, reason: "Requires OpenAI's own code library to run.", removed: '2026-12-28' })),
  // Each can be pointed at OpenAI, and none has a provider lockdown recipe yet. To bring one
  // back, write its recipe first (see goose-provider-lockdown.mdx), then delete its line here.
  ...(
    [
      ['ACP (Agent Control Plane)', 'go'],
      ['Agentic QE Fleet', 'py'],
      ['AgentOps', 'py'],
      ['AnythingLLM', 'js'],
      ['AutoGPT', 'py'],
      ['ClaraVerse', 'js'],
      ['Cline', 'js'],
      ['Crush', 'go'],
      ['Dify', 'py'],
      ['DSPy', 'py'],
      ['ElizaOS', 'js'],
      ['Google ADK', 'py'],
      ['GPT4All', 'py'],
      ['Helicone', 'js'],
      ['HiClaw', 'py'],
      ['Inspect', 'py'],
      ['Jan', 'js'],
      ['Kilo Code', 'js'],
      ['Laminar', 'rust'],
      ['Langflow', 'py'],
      ['Langfuse', 'js'],
      ['LiveKit Agents', 'js'],
      ['Mastra', 'js'],
      ['mcp-agent', 'py'],
      ['n8n', 'js'],
      ['NeMo Guardrails', 'py'],
      ['Notte', 'py'],
      ['OpenCode', 'js'],
      ['OpenHands', 'py'],
      ['OpenLLMetry', 'py'],
      ['PraisonAI', 'py'],
      ['PydanticAI', 'py'],
      ['Qwen Code', 'js'],
      ['Ruflo', 'js'],
      ['Semantic Kernel', 'py'],
      ['Strands Agents', 'py'],
      ['Swarms', 'py'],
      ['TEN Framework', 'py'],
      ['Warp', 'rust'],
      ['Weave', 'py'],
      // Found by a second search, of each tool's own source and instructions.
      ['Activepieces', 'js'],
      ['Agno', 'py'],
      ['Arize Phoenix', 'py'],
      ['AutoGen', 'py'],
      ['BeeAI Framework', 'js'],
      ['bolt.diy', 'js'],
      ['Bytebot', 'js'],
      ['Continue.dev', 'js'],
      ['Flowise', 'js'],
      ['LaVague', 'py'],
      ['Lead-Agent', 'js'],
      ['LlamaIndex', 'py'],
      ['Microsoft Agent Framework', 'py'],
      ['Onyx', 'py'],
      ['Open Interpreter', 'py'],
      ['OWL', 'py'],
      ['Plandex', 'go'],
      ['R2R', 'py'],
      ['RAGFlow', 'py'],
      ['Rebuff', 'py'],
      ['Roo Code', 'js'],
      ['SeleniumSelfHealing.Reqnroll', 'other'],
      ['Skyvern', 'py'],
      ['smolagents', 'py'],
      ['Stagehand', 'js'],
      ['txtai', 'py'],
      ['SWE-agent', 'py'],
    ] as const
  ).map(([name, ecosystem]) => ({ name, ecosystem, reason: 'Can be set to send data to OpenAI, and has no provider lockdown recipe yet.', removed: '2026-12-28' })),
];

/** "Browser Use", "browser_use" and "browser-use" are the same tool. */
const key = (name: string) => name.toLowerCase().replace(/[\s._-]+/g, '-');

export function isRemoved(row: { name: string; ecosystem: string }): boolean {
  return REMOVED.some((r) => r.ecosystem === row.ecosystem && key(r.name) === key(row.name));
}
