import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REPO_FILES, fromFiles, readManifest, requiredPackages } from './lib/required-packages.ts';

test('an optional npm package is left out, and a required one is kept', () => {
  const pkg = (json: object) => requiredPackages('package.json', JSON.stringify(json));
  assert.deepEqual(pkg({ peerDependencies: { openai: '1', zod: '4' }, peerDependenciesMeta: { openai: { optional: true } } }), ['zod']);
  assert.deepEqual(pkg({ peerDependencies: { openai: '1' }, peerDependenciesMeta: { openai: { optional: false } } }), ['openai']);
  assert.deepEqual(pkg({ peerDependencies: { openai: '1' } }), ['openai']);
  // npm lets optionalDependencies override the same name under dependencies.
  assert.deepEqual(pkg({ dependencies: { openai: '1', zod: '4' }, optionalDependencies: { openai: '1' } }), ['zod']);
  // Optional as a peer, but still required outright.
  assert.deepEqual(pkg({ dependencies: { openai: '1' }, peerDependencies: { openai: '1' }, peerDependenciesMeta: { openai: { optional: true } } }), ['openai']);
  assert.deepEqual(pkg({ devDependencies: { openai: '1' } }), []);
});

test('an optional Cargo package is left out, and a required one is kept', () => {
  const cargo = (toml: string) => requiredPackages('Cargo.toml', toml);
  assert.deepEqual(cargo('[dependencies]\nserde = "1"\nasync-openai = { version = "0.2", optional = true }\n'), ['serde']);
  assert.deepEqual(cargo('[dependencies]\nasync-openai = { version = "0.2", optional = false }\n'), ['async-openai']);
  assert.deepEqual(cargo('[dependencies.async-openai]\nversion = "0.2"\n'), ['async-openai']);
  assert.deepEqual(cargo("[target.'cfg(unix)'.dependencies]\nasync-openai = { version = \"0.2\", optional = true }\n"), []);
});

test('a requirements file that points somewhere else is not fully read', () => {
  const read = (text: string) => readManifest('requirements.txt', text);
  assert.deepEqual(read('requests>=2\n--index-url https://pypi.org/simple\n-c limits.txt\n'), { names: ['requests'], unread: [] });
  for (const line of ['-r base.txt', '--requirement=base.txt', '-e ./plugin', 'git+https://github.com/a/b', 'https://x.org/a.whl', './local']) {
    const r = read(`requests\n${line}\n`);
    assert.deepEqual(r.names, ['requests'], line);
    assert.equal(r.unread.length, 1, line);
  }
  assert.deepEqual(read('git+https://github.com/a/b#egg=openai').names, ['openai']);
});

test('a pyproject that keeps its list elsewhere is not fully read', () => {
  assert.equal(readManifest('pyproject.toml', '[project]\nname = "x"\ndynamic = ["version", "dependencies"]\n').unread.length, 1);
  assert.equal(readManifest('pyproject.toml', '[project]\nname = "x"\ndynamic = ["version"]\ndependencies = ["a"]\n').unread.length, 0);
});

test('one unreadable or unfinished file stops a repository from counting as read', () => {
  const files = (py: string) => [{ file: 'pyproject.toml', ecosystem: 'py' as const, text: py }, { file: 'package.json', ecosystem: 'js' as const, text: '{"dependencies":{"zod":"4"}}' }];
  const broken = fromFiles('a/b', 'py', files('[project\n'));
  assert.equal(broken.depth, 'partial');
  assert.match(broken.why!, /pyproject\.toml/);
  assert.equal(fromFiles('a/b', 'py', files('[project]\ndependencies = ["requests"]\n')).depth, 'direct');
  assert.equal(fromFiles('a/b', 'py', [{ file: 'requirements.txt', ecosystem: 'py', text: 'requests\n-r more.txt' }]).depth, 'partial');
});

test('a C or C++ program is not judged by the Python scripts beside it', () => {
  const text: Record<string, string> = {
    'pyproject.toml': '[project]\nname = "helper-scripts"\ndependencies = ["torch"]\n',
    'CMakeLists.txt': 'project("program" C CXX)\n',
  };
  const files = REPO_FILES.flatMap(([file, ecosystem]) => (text[file] ? [{ file, ecosystem, text: text[file]! }] : []));
  const r = fromFiles('a/program', 'other', files);
  assert.equal(r.depth, 'partial');
  assert.deepEqual(r.requires, []);
});
