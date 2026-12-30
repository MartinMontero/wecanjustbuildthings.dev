/**
 * Test lockdown recipes exactly as published, and save what happened under docs/tool-tests/evidence/.
 *
 *   npx tsx docs/tool-tests/rig/evidence.ts <work folder> [tool...]
 *
 * The work folder holds `run.sh` and `rig/`, laid out as README.md says. It needs Docker and the images.
 */
import { spawn } from 'node:child_process';
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { AFTER_DIR, filesFromRecipe, RUNS } from '../../../enforcement/lockdown-evidence.ts';

const IMAGES: Record<string, string> = { 'browser-use': 'wecan-test/bu-own', haystack: 'wecan-test/haystack', mem0: 'wecan-test/mem0' };
const tests = JSON.parse(readFileSync('data/tool-tests.json', 'utf8')) as Record<string, { package: string; evidence: string }>;
const [workArg, ...only] = process.argv.slice(2);
if (!workArg) throw new Error('name the work folder');
const work = resolve(workArg).replaceAll('\\', '/');

const KEYS = ['OPENAI_API_KEY=sk-CANARY-OPENAI-KEY-123456', 'OPENROUTER_API_KEY=sk-CANARY-OR-KEY-123456', 'XAI_API_KEY=CANARY-XAI-KEY-123456', 'BROWSER_USE_API_KEY=bu_CANARYKEY1234567890'];
const PROXY = ['HTTPS_PROXY=http://proxy.example:3128', 'HTTP_PROXY=http://proxy.example:3128', 'NO_PROXY=intranet.example'];

// Runs inside the container, so the version and the fingerprints are those of what really ran.
const inside = (pkg: string) => [
  `python -c "from importlib.metadata import version; print('package ${pkg}', version('${pkg}'))"`,
  `echo "proxy \${HTTPS_PROXY:-none}"`,
  `python -c "from importlib.metadata import distributions; print('installed', *sorted({d.metadata['Name'].lower().replace('_', '-') for d in distributions()}))"`,
  `for f in lockdown.py app.py hosts; do echo "sha256 $f $(sha256sum < /r/$f | cut -d' ' -f1)"; done`,
  `cmp /r/hosts /etc/hosts || exit 9`,
  `python /r/app.py; code=$?`,
  `sleep 14`, // a late report would still be caught
  `echo; echo "exit $code"`,
].join('\n');

async function run(slug: string, how: (typeof RUNS)[number]): Promise<void> {
  const { package: pkg, evidence } = tests[slug]!;
  const files = filesFromRecipe(readFileSync(`src/content/docs/recipes/${slug}-provider-lockdown.mdx`, 'utf8'), readFileSync(`${AFTER_DIR}/${slug}.py`, 'utf8'));
  if (!files) throw new Error(`${slug}: no code found on the recipe page`);
  const name = `ev-${slug}-${how}`, dir = `${work}/${name}`;
  mkdirSync(dir, { recursive: true });
  for (const [file, text] of Object.entries(files)) writeFileSync(`${dir}/${file}`, text);
  const env = ['PYTHONPATH=/r', 'PYTHONDONTWRITEBYTECODE=1', 'BH_CHROME_PATH=/headless-shell/headless-shell', ...KEYS, ...(how === 'proxy' ? PROXY : [])];
  const args = ['run.sh', name, IMAGES[slug]!, '90', '--shm-size', '512m', '-v', `${dir}:/r:ro`, '-v', `${dir}/hosts:/etc/hosts:ro`, ...env.flatMap((e) => ['-e', e]), '--', 'sh', '-c', inside(pkg)];
  await new Promise<void>((done, fail) => spawn('bash', args, { cwd: work, stdio: 'inherit' }).on('close', (c) => (c === 0 ? done() : fail(new Error(`${name} failed`)))));
  mkdirSync(evidence, { recursive: true });
  copyFileSync(`${work}/log/${name}/out.txt`, `${evidence}/${how}.txt`);
  copyFileSync(`${work}/log/${name}/seen.jsonl`, `${evidence}/${how}.jsonl`);
}

await Promise.all((only.length ? only : Object.keys(tests)).flatMap((slug) => RUNS.map((how) => run(slug, how))));
