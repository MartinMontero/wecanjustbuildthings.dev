import { lookupManifestParser } from '../../enforcement/layer1-direct/parsers/index.ts';
import type { DependencyRecord } from '../../enforcement/dependency-check.ts';
import type { Ecosystem } from '../../enforcement/types.ts';

/** The dependency files looked for at the top of a repository, in order. */
export const REPO_FILES: Array<[string, Ecosystem]> = [
  ['pyproject.toml', 'py'], ['requirements.txt', 'py'], ['package.json', 'js'], ['go.mod', 'go'], ['Cargo.toml', 'rust'],
  // No reader for this one: finding it marks the record as not fully read.
  ['CMakeLists.txt', 'other'],
];

/** The packages a dependency file requires, and anything in it that could not be followed. */
export function readManifest(file: string, text: string): { names: string[]; unread: string[] } {
  const parser = lookupManifestParser(file);
  if (!parser) throw new Error(`no parser for ${file}`);
  const { deps, warnings } = parser(text, file);
  return {
    names: deps.filter((d) => !d.optional && !/dev|optional|test|extra|group/i.test(d.dep_type ?? '')).map((d) => d.name),
    unread: warnings,
  };
}

/** Optional, development and test packages are left out. */
export const requiredPackages = (file: string, text: string): string[] => readManifest(file, text).names;

/**
 * What a repository's own dependency files say. The files in the tool's language are
 * used, or else the first one found. If any of those could not be read to the end, the
 * record says so instead of passing for a full read.
 */
export function fromFiles(repo: string, language: Ecosystem, files: Array<{ file: string; ecosystem: Ecosystem; text: string }>): DependencyRecord {
  const own = files.filter((f) => f.ecosystem === language);
  const use = own.length > 0 ? own : files.slice(0, 1);
  const names: string[] = [];
  const why: string[] = [];
  for (const f of use) {
    try {
      const read = readManifest(f.file, f.text);
      names.push(...read.names);
      why.push(...read.unread);
    } catch (err) {
      why.push(`${f.file} could not be read: ${(err as Error).message.split('\n')[0]}`);
    }
    if (/"workspaces"|\[workspace\]|\[tool\.uv\.workspace\]/.test(f.text)) why.push('only the top folder of the repository was read');
  }
  if (names.length === 0 && why.length === 0) why.push('its dependency file lists nothing');
  return {
    package: repo, depth: why.length > 0 ? 'partial' : 'direct', requires: [...new Set(names)].sort(),
    ...(use[0] && use[0].ecosystem !== language ? { ecosystem: use[0].ecosystem } : {}),
    ...(why.length > 0 ? { why: why.slice(0, 3).join('; ') } : {}),
  };
}
