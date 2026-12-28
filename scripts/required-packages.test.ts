import { test } from 'node:test';
import assert from 'node:assert/strict';
import { requiredPackages } from './lib/required-packages.ts';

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
