/**
 * schema.ts — reads an `aiw.handoff/1.x` brief from the AI Research Workbench.
 *
 * The contract (CC0) is in spec/handoff/, which stays the canonical copy until
 * it moves to its own repository, MartinMontero/wecan-handoff. This module is
 * the WeCan side of it:
 * TypeScript types plus a parser that treats the whole file as untrusted input.
 *
 * Threat-model rules applied here (DECISIONS.md D7 in the contract):
 *   - at most 256 KB, at most 8 levels of nesting, `__proto__`/`constructor`/
 *     `prototype` rejected anywhere — checked before any field is read;
 *   - every piece's source_id is unique, because acknowledgements are keyed by it;
 *   - fields are copied by an allowlist into fresh objects, never merged;
 *   - every address must be https (and is never fetched by WeCan);
 *   - text is kept verbatim as data. Callers render it as text, never markup.
 *
 * Pure: no network, no DOM, no storage. Nothing here reaches the Worker.
 */

export const HANDOFF_LIMITS = { maxBytes: 262_144, maxDepth: 8, reservedKeys: ['__proto__', 'constructor', 'prototype'] } as const;

export const PIECE_KINDS = ['paper', 'repo', 'tool', 'model', 'dataset', 'project', 'guide'] as const;
export const PIECE_ROLES = ['dependency', 'model_provider', 'dataset', 'reference'] as const;
const OPENNESS = ['open-source', 'open-weights', 'open-access', 'closed', 'unknown'] as const;
const COST = ['free', 'freemium', 'paid', 'unknown'] as const;
const RUNS = ['yes', 'partly', 'no', 'n/a', 'unknown'] as const;
const LINK_CHECK = ['ok', 'moved', 'dead', 'unverified'] as const;

export type PieceKind = (typeof PIECE_KINDS)[number];
export type PieceRole = (typeof PIECE_ROLES)[number];

export interface HandoffPiece {
  source_id: string;
  title: string;
  url: string;
  kind: PieceKind;
  role: PieceRole;
  license: string | null;
  org: string | null;
  facts?: { openness?: (typeof OPENNESS)[number]; cost?: (typeof COST)[number]; runs_locally?: (typeof RUNS)[number] };
  verification?: { status: (typeof LINK_CHECK)[number]; date?: string };
  notes?: string;
}

export interface HandoffReasoning {
  irreducible_need?: string;
  why?: string;
  inherited_assumptions?: string[];
  non_negotiable_success?: string[];
  human_decision?: string;
  open_questions?: string[];
}

export interface Handoff {
  schema: string;
  brief_id: string;
  created_at: string;
  source: { app: 'ai-research-workbench'; url: string };
  project: { name: string; goal: string; success_definition?: string; human_decision?: string };
  rules: { local_only: boolean; open_only: boolean; free_only: boolean; custom?: string[] };
  pieces: HandoffPiece[];
  gaps?: { layer?: string; gift?: string; why: string }[];
  reasoning?: HandoffReasoning;
  source_brief_markdown?: string;
  provenance?: { exported_at: string; notes_included: boolean; library_items?: number; library_checked_on?: string };
}

export type ParseResult =
  | { ok: true; handoff: Handoff; unknownFields: string[] }
  | { ok: false; errors: string[] };

const TOP_FIELDS = ['schema', 'brief_id', 'created_at', 'source', 'project', 'rules', 'pieces', 'gaps', 'reasoning', 'source_brief_markdown', 'provenance'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const SLUG = /^[a-z0-9-]{1,80}$/;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => v !== null && typeof v === 'object' && !Array.isArray(v);
const len = (s: string) => [...s].length;
const isStr = (v: unknown, max: number, min = 0): v is string => typeof v === 'string' && len(v) >= min && len(v) <= max;
const isList = (v: unknown): v is string[] => Array.isArray(v) && v.length <= 20 && v.every((x) => isStr(x, 1000, 1));
const oneOf = <T extends string>(v: unknown, list: readonly T[]): v is T => typeof v === 'string' && (list as readonly string[]).includes(v);

/** An https address with a host, no spaces, at most 2,048 characters. Nothing else is accepted. */
export function isHttpsUrl(v: unknown): v is string {
  if (typeof v !== 'string' || v.length > 2048 || !/^https:\/\/[^\s/?#]+[^\s]*$/.test(v)) return false;
  try { return new URL(v).protocol === 'https:'; } catch { return false; }
}

/** The domain of an https address, for display. Brief addresses are shown this way and never fetched. */
export function displayDomain(url: string): string {
  try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return ''; }
}

/** Size, depth and reserved-key limits, checked on the raw text before anything is read. */
export function structuralProblems(text: string): string[] {
  const out: string[] = [];
  if (new TextEncoder().encode(text).length > HANDOFF_LIMITS.maxBytes) out.push('The file is larger than 256 KB, so it was not read.');
  if (out.length) return out;
  let value: unknown;
  try { value = JSON.parse(text); } catch { return ['The file is not a readable handoff (it is not valid JSON).']; }
  const walk = (v: unknown, depth: number): boolean => {
    if (v === null || typeof v !== 'object') return true;
    if (depth > HANDOFF_LIMITS.maxDepth) { out.push('The file nests more deeply than a handoff can, so it was not read.'); return false; }
    for (const k of Object.keys(v)) {
      if ((HANDOFF_LIMITS.reservedKeys as readonly string[]).includes(k)) { out.push(`The file uses the reserved name "${k}", so it was not read.`); return false; }
      if (!walk((v as Obj)[k], depth + 1)) return false;
    }
    return true;
  };
  walk(value, 1);
  return out;
}

/**
 * Parse a handoff file's text. Returns the brief copied field by field into fresh
 * objects, or plain-language reasons it was refused. Unknown top-level fields are
 * listed (so the screen can say they were ignored) but never copied.
 */
export function parseHandoff(text: string): ParseResult {
  const structural = structuralProblems(text);
  if (structural.length) return { ok: false, errors: structural };
  const raw: unknown = JSON.parse(text);
  if (!isObj(raw)) return { ok: false, errors: ['The file is not a handoff.'] };
  const errors: string[] = [];

  const schema = raw.schema;
  if (typeof schema !== 'string' || !/^aiw\.handoff\/\d+\.\d+$/.test(schema)) return { ok: false, errors: ['This is not a handoff from the AI Research Workbench.'] };
  if (!/^aiw\.handoff\/1\.\d+$/.test(schema)) return { ok: false, errors: [`This handoff uses version ${schema.split('/')[1]}, which WeCan does not read yet. Export it again from the Workbench, or check for an update.`] };

  if (!isStr(raw.brief_id, 36) || !UUID.test(raw.brief_id)) errors.push('The brief has no valid id.');
  if (!isStr(raw.created_at, 40) || !TIMESTAMP.test(raw.created_at)) errors.push('The brief has no valid creation time.');
  const src = raw.source;
  if (!isObj(src) || src.app !== 'ai-research-workbench' || !isHttpsUrl(src.url)) errors.push('The brief does not say it came from the AI Research Workbench.');

  const p = raw.project;
  let project: Handoff['project'] | null = null;
  if (!isObj(p)) errors.push('The brief has no project.');
  else {
    if (!isStr(p.name, 120, 1)) errors.push('The project needs a name of 120 characters or fewer.');
    if (!isStr(p.goal, 2000, 1)) errors.push('The project needs a goal of 2,000 characters or fewer.');
    if (p.success_definition != null && !isStr(p.success_definition, 2000)) errors.push('What good looks like is longer than 2,000 characters.');
    if (p.human_decision != null && !isStr(p.human_decision, 1000)) errors.push('What a person always decides is longer than 1,000 characters.');
    if (isStr(p.name, 120, 1) && isStr(p.goal, 2000, 1)) {
      project = { name: p.name, goal: p.goal };
      if (isStr(p.success_definition, 2000)) project.success_definition = p.success_definition;
      if (isStr(p.human_decision, 1000)) project.human_decision = p.human_decision;
    }
  }

  const r = raw.rules;
  let rules: Handoff['rules'] | null = null;
  if (!isObj(r) || typeof r.local_only !== 'boolean' || typeof r.open_only !== 'boolean' || typeof r.free_only !== 'boolean') errors.push('The brief’s rules are missing.');
  else if (r.custom != null && !isList(r.custom)) errors.push('Custom rules must be up to 20 lines of 1,000 characters or fewer.');
  else {
    rules = { local_only: r.local_only, open_only: r.open_only, free_only: r.free_only };
    if (isList(r.custom)) rules.custom = [...r.custom];
  }

  const pieces: HandoffPiece[] = [];
  if (!Array.isArray(raw.pieces) || raw.pieces.length > 200) errors.push('The brief needs a list of up to 200 pieces.');
  else raw.pieces.forEach((x: unknown, i: number) => {
    const at = isObj(x) && isStr(x.title, 200, 1) ? x.title : `Piece ${i + 1}`;
    if (!isObj(x)) { errors.push(`${at} is not a piece.`); return; }
    const bad: string[] = [];
    if (!isStr(x.source_id, 80) || !SLUG.test(x.source_id)) bad.push(`${at} has no valid id.`);
    if (!isStr(x.title, 200, 1)) bad.push(`${at} needs a title of 200 characters or fewer.`);
    if (!isHttpsUrl(x.url)) bad.push(`${at} does not have a secure (https) address.`);
    if (!oneOf(x.kind, PIECE_KINDS)) bad.push(`${at} has an unknown kind.`);
    if (!oneOf(x.role, PIECE_ROLES)) bad.push(`${at} has a role WeCan does not know.`);
    for (const k of ['license', 'org'] as const) if (x[k] != null && !isStr(x[k], 200)) bad.push(`${at}: ${k} is too long.`);
    const f = x.facts;
    if (f != null && (!isObj(f) || (f.openness != null && !oneOf(f.openness, OPENNESS)) || (f.cost != null && !oneOf(f.cost, COST)) || (f.runs_locally != null && !oneOf(f.runs_locally, RUNS)))) bad.push(`${at} has facts WeCan does not recognise.`);
    const v = x.verification;
    if (v != null && (!isObj(v) || !oneOf(v.status, LINK_CHECK) || (v.date != null && !(typeof v.date === 'string' && DAY.test(v.date))))) bad.push(`${at} has an unreadable link check.`);
    if (x.notes != null && !isStr(x.notes, 2000)) bad.push(`The note on ${at} is longer than 2,000 characters.`);
    if (bad.length) { errors.push(...bad); return; }
    const piece: HandoffPiece = {
      source_id: x.source_id as string, title: x.title as string, url: x.url as string,
      kind: x.kind as PieceKind, role: x.role as PieceRole,
      license: (x.license as string | null | undefined) ?? null, org: (x.org as string | null | undefined) ?? null,
    };
    if (isObj(f)) {
      const facts: NonNullable<HandoffPiece['facts']> = {};
      if (oneOf(f.openness, OPENNESS)) facts.openness = f.openness;
      if (oneOf(f.cost, COST)) facts.cost = f.cost;
      if (oneOf(f.runs_locally, RUNS)) facts.runs_locally = f.runs_locally;
      piece.facts = facts;
    }
    if (isObj(v) && oneOf(v.status, LINK_CHECK)) piece.verification = typeof v.date === 'string' ? { status: v.status, date: v.date } : { status: v.status };
    if (typeof x.notes === 'string') piece.notes = x.notes;
    pieces.push(piece);
  });

  // Acknowledgements and reconciliation rows are keyed by source_id, so it must be unique (contract D7).
  const seen = new Set<string>(), dup = new Set<string>();
  for (const p of pieces) { if (seen.has(p.source_id)) dup.add(p.source_id); seen.add(p.source_id); }
  if (dup.size) errors.push(`Two pieces share the id ${[...dup].map((d) => `“${d}”`).join(', ')}, so they could not be checked one by one. Export the brief again from the Workbench.`);

  let gaps: Handoff['gaps'];
  if (raw.gaps != null) {
    const ok = Array.isArray(raw.gaps) && raw.gaps.length <= 50 && raw.gaps.every((g: unknown) => isObj(g) && isStr(g.why, 1000, 1) && (g.layer == null || (typeof g.layer === 'string' && SLUG.test(g.layer))) && (g.gift == null || (typeof g.gift === 'string' && SLUG.test(g.gift))));
    if (!ok) errors.push('The list of missing parts is unreadable.');
    else gaps = (raw.gaps as Obj[]).map((g) => {
      const out: { layer?: string; gift?: string; why: string } = { why: g.why as string };
      if (typeof g.layer === 'string') out.layer = g.layer;
      if (typeof g.gift === 'string') out.gift = g.gift;
      return out;
    });
  }

  let reasoning: HandoffReasoning | undefined;
  if (raw.reasoning != null) {
    const q = raw.reasoning;
    if (!isObj(q)) errors.push('The reasoning is unreadable.');
    else {
      const bad =
        (q.irreducible_need != null && !isStr(q.irreducible_need, 1000)) ||
        (q.why != null && !isStr(q.why, 2000)) ||
        (q.human_decision != null && !isStr(q.human_decision, 1000)) ||
        (['inherited_assumptions', 'non_negotiable_success', 'open_questions'] as const).some((k) => q[k] != null && !isList(q[k]));
      if (bad) errors.push('The reasoning has an answer that is too long or unreadable.');
      else {
        reasoning = {};
        for (const k of ['irreducible_need', 'why', 'human_decision'] as const) if (typeof q[k] === 'string') reasoning[k] = q[k] as string;
        for (const k of ['inherited_assumptions', 'non_negotiable_success', 'open_questions'] as const) if (isList(q[k])) reasoning[k] = [...(q[k] as string[])];
      }
    }
  }

  if (raw.source_brief_markdown != null && !isStr(raw.source_brief_markdown, 65_536)) errors.push('The written plan in the brief is too long.');

  let provenance: Handoff['provenance'];
  const pv = raw.provenance;
  if (pv != null) {
    const ok = isObj(pv) && typeof pv.exported_at === 'string' && TIMESTAMP.test(pv.exported_at) && typeof pv.notes_included === 'boolean' &&
      (pv.library_items == null || (Number.isInteger(pv.library_items) && (pv.library_items as number) >= 0)) &&
      (pv.library_checked_on == null || (typeof pv.library_checked_on === 'string' && DAY.test(pv.library_checked_on)));
    if (!ok) errors.push('The export record is unreadable.');
    else {
      const o = pv as Obj;
      provenance = { exported_at: o.exported_at as string, notes_included: o.notes_included as boolean };
      if (typeof o.library_items === 'number') provenance.library_items = o.library_items;
      if (typeof o.library_checked_on === 'string') provenance.library_checked_on = o.library_checked_on;
    }
  }

  if (errors.length || !project || !rules || !isObj(src)) return { ok: false, errors: [...new Set(errors)] };
  const handoff: Handoff = {
    schema, brief_id: raw.brief_id as string, created_at: raw.created_at as string,
    source: { app: 'ai-research-workbench', url: src.url as string }, project, rules, pieces,
  };
  if (gaps) handoff.gaps = gaps;
  if (reasoning) handoff.reasoning = reasoning;
  if (typeof raw.source_brief_markdown === 'string') handoff.source_brief_markdown = raw.source_brief_markdown;
  if (provenance) handoff.provenance = provenance;
  return { ok: true, handoff, unknownFields: Object.keys(raw).filter((k) => !TOP_FIELDS.includes(k)) };
}
