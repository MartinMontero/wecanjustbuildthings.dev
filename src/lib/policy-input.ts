/**
 * policy-input.ts — parse the PolicyChecker textarea into dependencies to screen.
 *
 * Pure + framework-free so the parsing is unit-testable apart from the island. The
 * actual policy decision is made by enforcement/matcher.ts (matchDependency); this
 * only turns pasted text into { name, ecosystem } records.
 */
import type { Ecosystem } from '../../enforcement/types.ts';

export interface ParsedDep {
  name: string;
  ecosystem: Ecosystem;
  /** The version or range asked for, as written. Left out when none was given. */
  version?: string;
}

const ECOSYSTEMS = new Set<string>(['js', 'rust', 'py', 'go', 'elixir', 'dart', 'ruby', 'kotlin', 'other']);
const PACKAGE_JSON_FIELDS = ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies'];

/**
 * Detect input the user clearly meant as a package.json but that isn't valid JSON,
 * so the UI can show a parse error instead of silently line-parsing the blob into
 * one bogus "dependency" and reporting it clean. Only flags `{`-leading text that
 * fails `JSON.parse`; a plain name list (or valid JSON) returns null.
 */
export function dependencyInputError(raw: string): string | null {
  const text = raw.trim();
  if (!text.startsWith('{')) return null;
  try {
    JSON.parse(text);
    return null;
  } catch {
    return "That looks like a package.json but couldn't be parsed as JSON. Paste a valid package.json, or list one dependency per line.";
  }
}

/** `"ai": "npm:openai@4"` installs openai, whatever it is called here. */
function named(name: string, spec: string, ecosystem: Ecosystem): ParsedDep {
  const alias = /^npm:(@?[^@]+)(?:@(.+))?$/.exec(spec);
  const version = (alias ? alias[2] : spec)?.trim();
  return { name: alias ? alias[1]! : name, ecosystem, ...(version ? { version } : {}) };
}

function parseLine(line: string, defaultEcosystem: Ecosystem): ParsedDep {
  // A line copied out of a package.json: "zod": "^3.1.0",
  const json = /^"([^"]+)"\s*:\s*"([^"]*)"/.exec(line);
  if (json) return named(json[1]!, json[2]!, 'js');
  const words = line.split(';')[0]!.replace(/"/g, '').trim().replace(/,+$/, '').split(/\s+/);
  const ecosystem = words.length > 1 && ECOSYSTEMS.has(words.at(-1)!) ? (words.pop() as Ecosystem) : defaultEcosystem;
  // name@1.2, name==1.2, name[extra]>=1,<2, name v1.2
  const m = /^(@?[^@\s=<>~!^[{]+)(?:\[[^\]]*\])?(?:\s*@\s*|\s+(?=v?\d)|\s*(?=[=<>~!^]))(.+)$/.exec(words.join(' '));
  if (m) return named(m[1]!, m[2]!, ecosystem);
  return { name: (words[0] ?? '').replace(/,/g, '').replace(/\[[^\]]*\]$/, ''), ecosystem };
}

/**
 * Accepts either a pasted package.json — every name across its dependency blocks,
 * all treated as the 'js' ecosystem — or a plain list, one dependency per line as
 * "name", with a version and an ecosystem after it if wanted. Lines starting with '#' are ignored, surrounding
 * quotes/commas are stripped (so pasted JSON lines work), and empty names are dropped.
 */
export function parseDependencyInput(raw: string, defaultEcosystem: Ecosystem): ParsedDep[] {
  const text = raw.trim();
  if (!text) return [];

  // package.json first: only when it parses AND yields at least one dependency.
  if (text.startsWith('{')) {
    try {
      const json = JSON.parse(text) as Record<string, unknown>;
      const out: ParsedDep[] = [];
      for (const field of PACKAGE_JSON_FIELDS) {
        const block = json[field];
        if (block && typeof block === 'object') {
          for (const [name, spec] of Object.entries(block as Record<string, unknown>)) out.push(named(name, typeof spec === 'string' ? spec : '', 'js'));
        }
      }
      if (out.length) return out;
    } catch {
      /* not valid JSON — fall through to line parsing */
    }
  }

  // Otherwise: one dependency per line.
  return text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('#'))
    .map((l) => parseLine(l, defaultEcosystem))
    .filter((d) => d.name.length > 0);
}
