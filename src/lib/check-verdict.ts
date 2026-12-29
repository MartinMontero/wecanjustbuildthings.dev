/**
 * check-verdict.ts — the answer Check gives for one package.
 *
 * "Clean" is reserved for packages whose whole dependency tree was read, at the
 * version asked for, in the last 90 days. For anything else the page says what was
 * not checked, so a missing or old record can never look like a pass.
 */
import { matchDependency } from '../../enforcement/matcher.ts';
import type { DependencyRecord } from '../../enforcement/dependency-check.ts';
import type { Ecosystem, ExcludedOrg } from '../../enforcement/types.ts';
import { isOld } from '../../enforcement/dependency-check.ts';
import { fits } from './version-match.ts';

/** `at` is always the version we read, which the page shows beside the answer. */
export type Verdict =
  | { kind: 'blocked'; org: string; signal: string }
  | { kind: 'requires'; org: string; via: string; at?: string; recipe?: string }
  /** `madeBy`: an open library first made by an excluded company, which the policy allows. */
  | { kind: 'clean'; at?: string; madeBy?: string }
  /** version: we read another version (`via` is set if that one needs blocked code). old: read too long ago. */
  | { kind: 'unchecked'; depth: 'direct' | 'none' | 'version' | 'old'; at?: string; org?: string; via?: string; madeBy?: string };

const WORST = ['blocked', 'requires', 'unchecked', 'clean'];

/** Problems first; equal answers keep the order they were pasted in. */
export function worstFirst<T>(rows: readonly T[], kind: (row: T) => Verdict['kind']): T[] {
  return [...rows].sort((a, b) => WORST.indexOf(kind(a)) - WORST.indexOf(kind(b)));
}

/** Short keys: this file is downloaded by every visitor who opens Check. */
export interface CheckIndexEntry {
  /** a = all the way down, d = only what it names itself, n = could not be read */
  d: 'a' | 'd' | 'n';
  /** The excluded package it needs, and the company behind it. */
  r?: string;
  o?: string;
  /** The version that was read, and the day it was read. */
  v?: string;
  c?: string;
  /** The lockdown recipe that was tested on this version. */
  l?: string;
  /** The excluded company that first made it. */
  m?: string;
}
export type CheckIndex = Record<string, CheckIndexEntry>;

function keyOf(name: string, ecosystem: Ecosystem): string {
  const n = name.toLowerCase();
  return `${ecosystem}:${ecosystem === 'py' ? n.replace(/[-_.]+/g, '-') : n}`;
}

/** A record read from a repository is named owner/repo, which nobody types as a dependency. */
const isRepoName = (name: string, ecosystem: Ecosystem) => ecosystem !== 'go' && !name.startsWith('@') && name.includes('/');

export function buildCheckIndex(
  items: Array<{ ecosystem: Ecosystem; record: DependencyRecord; origin?: string; recipe?: string }>,
  orgs: ExcludedOrg[],
): CheckIndex {
  const out: CheckIndex = {};
  for (const { ecosystem, record, origin, recipe } of items) {
    if (isRepoName(record.package, ecosystem)) continue;
    const entry: CheckIndexEntry = { d: record.depth === 'all' ? 'a' : record.depth === 'direct' ? 'd' : 'n' };
    if (record.version) entry.v = record.version;
    if (record.checked) entry.c = record.checked;
    if (origin) entry.m = origin;
    for (const name of record.requires) {
      const hit = matchDependency({ name, ecosystem: record.ecosystem ?? ecosystem, source_file: record.package }, orgs)[0];
      if (hit) {
        entry.r = name;
        entry.o = hit.org_key;
        if (recipe) entry.l = recipe;
        break;
      }
    }
    out[keyOf(record.package, ecosystem)] = entry;
  }
  return out;
}

export function verdict(
  dep: { name: string; ecosystem: Ecosystem; version?: string },
  orgs: ExcludedOrg[],
  index: CheckIndex | null,
  today: Date = new Date(),
): Verdict {
  const own = matchDependency({ name: dep.name, ecosystem: dep.ecosystem, source_file: 'input' }, orgs)[0];
  if (own) return { kind: 'blocked', org: own.org_key, signal: own.signal };
  const key = keyOf(dep.name, dep.ecosystem);
  const entry = index && Object.hasOwn(index, key) ? index[key] : undefined;
  if (!entry) return { kind: 'unchecked', depth: 'none' };
  const at = entry.v ? { at: entry.v } : {};
  const made = entry.m ? { madeBy: entry.m } : {};
  const needs = entry.r && entry.o ? { org: entry.o, via: entry.r } : null;
  if (!fits(dep.version, entry.v)) return { kind: 'unchecked', depth: 'version', ...at, ...needs, ...made };
  if (needs) return { kind: 'requires', ...needs, ...at, ...(entry.l ? { recipe: entry.l } : {}) };
  if (entry.d !== 'a') return { kind: 'unchecked', depth: entry.d === 'd' ? 'direct' : 'none', ...at, ...made };
  if (isOld(entry.c, today)) return { kind: 'unchecked', depth: 'old', ...at, ...made };
  return { kind: 'clean', ...at, ...made };
}
