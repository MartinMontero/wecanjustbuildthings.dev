import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDependencyInput, dependencyInputError } from './policy-input.ts';

test('empty / whitespace input yields no dependencies', () => {
  assert.deepEqual(parseDependencyInput('', 'js'), []);
  assert.deepEqual(parseDependencyInput('   \n  ', 'js'), []);
});

test('parses a package.json across all four dependency blocks as js', () => {
  const pkg = JSON.stringify({
    name: 'demo',
    dependencies: { react: '^18', svelte: '^5' },
    devDependencies: { vite: '^5' },
    optionalDependencies: { fsevents: '*' },
    peerDependencies: { typescript: '^5' },
  });
  const out = parseDependencyInput(pkg, 'py'); // default ignored for package.json
  assert.deepEqual(out.map((d) => d.name).sort(), ['fsevents', 'react', 'svelte', 'typescript', 'vite']);
  assert.ok(out.every((d) => d.ecosystem === 'js'));
});

test('a JSON object with no dependency blocks falls through to line parsing', () => {
  // valid JSON, starts with '{', but no deps → treated as a one-line list
  const out = parseDependencyInput('{"name":"demo"}', 'js');
  assert.equal(out.length, 1);
  assert.equal(out[0]!.name, '{name:demo}'); // quotes/commas stripped from the single line
});

test('parses a plain list, one dep per line, ignoring blanks and # comments', () => {
  const out = parseDependencyInput('react\n\n# a comment\nsvelte\n', 'js');
  assert.deepEqual(out, [
    { name: 'react', ecosystem: 'js' },
    { name: 'svelte', ecosystem: 'js' },
  ]);
});

test('a per-line ecosystem token overrides the default; otherwise the default applies', () => {
  const out = parseDependencyInput('serde rust\ntokio rust\nflask', 'py');
  assert.deepEqual(out, [
    { name: 'serde', ecosystem: 'rust' },
    { name: 'tokio', ecosystem: 'rust' },
    { name: 'flask', ecosystem: 'py' },
  ]);
});

test('strips surrounding quotes/commas so pasted package.json lines work, and drops empties', () => {
  const out = parseDependencyInput('"react",\n","\n@scope/pkg', 'js');
  assert.deepEqual(out, [
    { name: 'react', ecosystem: 'js' },     // from `"react",`
    { name: '@scope/pkg', ecosystem: 'js' }, // the `","` line cleaned to '' and was dropped
  ]);
});

test('malformed JSON starting with { degrades to line parsing without throwing', () => {
  assert.doesNotThrow(() => parseDependencyInput('{ not valid json', 'js'));
});

test('dependencyInputError flags {-leading text that is not valid JSON', () => {
  // The bug F2 fixes: this used to line-parse into one bogus dep and report "clean".
  const e1 = dependencyInputError('{ "dependencies": { bad');
  const e2 = dependencyInputError('{ not valid json');
  assert.ok(e1 && /couldn't be parsed/.test(e1));
  assert.ok(e2 && /couldn't be parsed/.test(e2));
});

test('dependencyInputError returns null for valid JSON and for plain name lists', () => {
  assert.equal(dependencyInputError('{"dependencies":{"react":"^18"}}'), null); // valid package.json
  assert.equal(dependencyInputError('{}'), null);                                // valid, empty
  assert.equal(dependencyInputError('react\nsvelte\n@atproto/api'), null);       // name list
  assert.equal(dependencyInputError('   '), null);                               // empty
});

test('the version asked for is kept, in the way each language writes it', () => {
  const pkg = JSON.stringify({ dependencies: { langchain: '0.0.100', zod: '^4.0.0' } });
  assert.deepEqual(parseDependencyInput(pkg, 'js').map((d) => [d.name, d.version]), [['langchain', '0.0.100'], ['zod', '^4.0.0']]);
  const one = (line: string, eco: 'js' | 'py' | 'go' | 'rust' | 'kotlin') => parseDependencyInput(line, eco)[0];
  assert.deepEqual(one('zod@3.1.0', 'js'), { name: 'zod', ecosystem: 'js', version: '3.1.0' });
  assert.deepEqual(one('@scope/pkg@^2', 'js'), { name: '@scope/pkg', ecosystem: 'js', version: '^2' });
  assert.deepEqual(one('"zod": "^3.1.0",', 'js'), { name: 'zod', ecosystem: 'js', version: '^3.1.0' });
  assert.deepEqual(one('requests>=2,<3', 'py'), { name: 'requests', ecosystem: 'py', version: '>=2,<3' });
  assert.deepEqual(one('uvicorn[standard] == 0.30.0 ; python_version > "3.8"', 'py'), { name: 'uvicorn', ecosystem: 'py', version: '== 0.30.0' });
  assert.deepEqual(one('github.com/a/b v1.2.3 go', 'js'), { name: 'github.com/a/b', ecosystem: 'go', version: 'v1.2.3' });
  assert.deepEqual(one('com.facebook.react:react-native', 'kotlin'), { name: 'com.facebook.react:react-native', ecosystem: 'kotlin' });
});

test('a blocked name is still seen with a version beside it, or behind an npm alias', () => {
  assert.equal(parseDependencyInput('openai==1.0', 'py')[0]!.name, 'openai');
  const pkg = JSON.stringify({ dependencies: { ai: 'npm:openai@4.0.0', other: 'npm:@openai/agents' } });
  assert.deepEqual(parseDependencyInput(pkg, 'js').map((d) => [d.name, d.version]), [['openai', '4.0.0'], ['@openai/agents', undefined]]);
});
