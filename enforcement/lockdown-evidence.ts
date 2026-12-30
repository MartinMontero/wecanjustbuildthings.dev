import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { ToolTest } from './dependency-check.ts';
import { matchDependency } from './matcher.ts';
import type { ExcludedOrg } from './types.ts';

/**
 * Whether a lockdown recipe was really tested. Nothing here takes anyone's word for it: each
 * sealed run (docs/tool-tests/rig/evidence.ts) prints the tool's version, the fingerprints of the
 * files it ran, every package installed beside it and how it ended, and a recorder beside it writes down every contact. This reads
 * both, and compares the fingerprints with the recipe as it is published now.
 */
export const RUNS = ['direct', 'proxy'] as const;
/** The proxy each run must have been given. A locked-down tool may never use it, so the log alone cannot tell. */
const PROXY = { direct: 'none', proxy: 'http://proxy.example:3128' };
/**
 * The only excluded packages a tested tool may need, and the address its recipe must block for each.
 * `tiktoken` counts words. It fetches its word lists from OpenAI's storage.
 */
export const LOCKABLE: Readonly<Record<string, string>> = { openai: 'api.openai.com', tiktoken: 'openaipublic.blob.core.windows.net' };
export const AFTER_DIR = 'docs/tool-tests/rig/after';

export const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex');
const unix = (text: string) => text.replaceAll('\r\n', '\n');

/** The files a reader makes by following the recipe, plus the test's own lines at the end of app.py. */
export function filesFromRecipe(page: string, after: string): Record<'lockdown.py' | 'app.py' | 'hosts', string> | null {
  const text = unix(page);
  const code = (name: string) => new RegExp('^```python title="' + name.replace('.', '\\.') + '"[^\\n]*\\n([\\s\\S]*?)^```$', 'm').exec(text)?.[1];
  const [lockdown, app] = [code('lockdown.py'), code('app.py')];
  const hosts = [...text.matchAll(/^[ \t]*(0\.0\.0\.0 \S+)[ \t]*$/gm)].map((m) => m[1]);
  if (!lockdown || !app || hosts.length === 0) return null;
  return { 'lockdown.py': lockdown, 'app.py': `${app}\n${unix(after)}`, hosts: `127.0.0.1 localhost\n${hosts.join('\n')}\n` };
}

/** Names ending in .example belong to nobody, so the test pages and the test proxy use them. */
const ALLOWED = /^(localhost|127\.0\.0\.1|([a-z0-9-]+\.)+example)$/;
const HARMLESS_KINDS = new Set(['blocked by the hosts file', 'tools', 'tool-call', 'tls-refused']);

/** Every contact in a recorder's log that should not be there. An empty log proves nothing, so it fails too. */
export function judgeLog(log: string): string[] {
  const problems = new Set<string>();
  let model = false;
  for (const line of log.split('\n').filter((l) => l.trim())) {
    let r: Record<string, unknown>;
    try {
      r = JSON.parse(line) as Record<string, unknown>;
    } catch {
      problems.add('a line of the log cannot be read');
      continue;
    }
    if (HARMLESS_KINDS.has(String(r.kind))) continue;
    const name = r.kind === 'request' ? r.host : r.kind === 'connect' ? r.ip : r.name;
    const host = String(name ?? '').toLowerCase().replace(/:\d+$/, '').replace(/\.$/, '');
    // The recorder's own address. What arrives there is also written down by name.
    if (r.kind === 'connect' && host === '10.99.99.99') continue;
    if (!['request', 'dns', 'tls', 'connect', 'THROUGH THE PROXY to'].includes(String(r.kind))) problems.add(`"${String(r.kind)}" in the log`);
    else if (!ALLOWED.test(host)) problems.add(`it contacted ${host || 'an unnamed address'}`);
    else if (r.kind === 'request' && host === 'localhost' && r.port === 11434 && /\/chat\/completions$/.test(String(r.path))) model = true;
  }
  if (!model) problems.add('the model on this computer was never asked anything');
  return [...problems];
}

/** What is wrong with a test's evidence. An empty list means the recipe passed, as published, on that version. */
export function evidenceProblems(slug: string, test: ToolTest, page: string, orgs: ExcludedOrg[], root = '.'): string[] {
  const read = (path: string) => (existsSync(resolve(root, path)) ? unix(readFileSync(resolve(root, path), 'utf8')) : null);
  if (typeof test.evidence !== 'string' || !test.evidence) return ['no evidence is listed'];
  const after = read(`${AFTER_DIR}/${slug}.py`);
  if (after === null) return [`${AFTER_DIR}/${slug}.py is missing`];
  const files = filesFromRecipe(page, after);
  if (!files) return ['the recipe page has no lockdown.py, app.py or list of blocked names'];
  const problems: string[] = [];
  for (const run of RUNS) {
    const [out, log] = [read(`${test.evidence}/${run}.txt`), read(`${test.evidence}/${run}.jsonl`)];
    if (out === null || log === null) {
      problems.push(`${run}: the record of the run is missing`);
      continue;
    }
    const lines = out.trimEnd().split('\n');
    if (lines[0] !== `package ${test.package} ${test.version}`) problems.push(`${run}: it ran "${lines[0]}", not ${test.package} ${test.version}`);
    if (lines[1] !== `proxy ${PROXY[run]}`) problems.push(`${run}: it ran with "${lines[1]}"`);
    const installed = lines[2]?.startsWith('installed ') ? lines[2].split(' ').slice(1) : [];
    if (!installed.includes(test.package)) problems.push(`${run}: the list of installed packages is missing`);
    for (const name of installed) {
      if (matchDependency({ name, ecosystem: 'py', source_file: slug }, orgs).length === 0) continue;
      if (!Object.hasOwn(LOCKABLE, name)) problems.push(`${run}: it installs ${name}, from a company we exclude`);
      else if (!files.hosts.includes(`0.0.0.0 ${LOCKABLE[name]}\n`)) problems.push(`${run}: it installs ${name}, and the recipe does not block ${LOCKABLE[name]}`);
    }
    for (const [i, [name, text]] of Object.entries(files).entries()) {
      if (lines[i + 3] !== `sha256 ${name} ${sha256(text)}`) problems.push(`${run}: the recipe's ${name} has changed since the test`);
    }
    if (lines.at(-1) !== 'exit 0') problems.push(`${run}: the program did not finish properly`);
    for (const p of judgeLog(log)) problems.push(`${run}: ${p}`);
  }
  return problems;
}
