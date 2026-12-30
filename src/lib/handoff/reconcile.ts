/**
 * reconcile.ts — checks a Workbench brief against WeCan's catalog and exclusion
 * policy, and says what it found. It decides nothing for the builder and
 * generates nothing: this is the report the import screen shows.
 *
 * The rules (contract DECISIONS.md D4–D6):
 *   - Policy gates and reasoning gaps are kept apart. A reasoning gap never
 *     blocks; a persuasive answer never admits a blocked dependency. The
 *     reasoning block is not an input to any policy decision below.
 *   - Workbench metadata is never policy evidence. Its facts are used only to
 *     check the builder's OWN rules (keep it local, open only, nothing paid).
 *   - Matching is by canonical address first, then by exact unique name. No
 *     fuzzy matching: an unmatched dependency is a hard gate for "policy-clean".
 *   - "Policy-clean" needs: the policy loaded, the catalog loaded, at least one
 *     dependency, none blocked, none unmatched, and every advisory or
 *     under-review dependency explicitly acknowledged.
 *
 * Pure and offline: the caller supplies the catalog (/catalog.json) and policy
 * (/policy.json) it already loaded. Nothing here fetches or reaches the Worker.
 */
import { matchGitHubOwner } from '../../../enforcement/matcher.ts';
import type { ExcludedOrg, ProviderSignals } from '../../../enforcement/types.ts';
import { eligibleForStack, autoPickable } from '../studio-stack.ts';
import { displayDomain, type Handoff, type HandoffPiece, type PieceRole } from './schema.ts';

/** The fields of a /catalog.json entry the reconciler reads. */
export interface CatalogItem {
  name: string;
  url: string;
  kind?: string;
  repo?: string | null;
  registry?: string | null;
  homepage?: string | null;
  verification?: string;
  advisory?: string | null;
  blockedReason?: string | null;
  license?: string;
  version?: string | null;
  /** How much of what it needs was read. Left out for datasets. */
  deps?: string | null;
  /** The recipe a tool may only be used with, because it needs OpenAI's own library. */
  lockdownRecipe?: string | null;
}

export type ReconcileStatus =
  | 'blocked'
  | 'unmatched_dependency'
  | 'rule_conflict'
  | 'matched_advisory'
  | 'matched_under_review'
  | 'matched_eligible'
  | 'reference_only'
  | 'reasoning_gap';

/** Most serious first. A piece's primary status is the first of these that applies. */
export const STATUS_ORDER: ReconcileStatus[] = ['blocked', 'unmatched_dependency', 'rule_conflict', 'matched_advisory', 'matched_under_review', 'matched_eligible', 'reference_only'];

export type BlockReason =
  | { by: 'catalog'; detail: string | null }
  | { by: 'owner'; org: string; owner: string }
  | { by: 'needs'; org: string; needs: string }
  | { by: 'endpoint'; org: string; host: string };

export interface PieceRow {
  source_id: string;
  title: string;
  domain: string;
  role: PieceRole;
  status: ReconcileStatus;
  /** Other statuses that also apply, most serious first. */
  also: ReconcileStatus[];
  match: { name: string; page: string; verification: string; advisory: string | null; autoPickable: boolean; license: string | null; version: string | null; by: 'address' | 'name' } | null;
  blocked: BlockReason | null;
  /** The builder's own rules this piece breaks, by rule key. */
  rules: ('local_only' | 'open_only' | 'free_only')[];
  /** True when a person must acknowledge this piece before the stack can be called policy-clean. */
  needsAck: boolean;
  acknowledged: boolean;
  /** True when a near-miss or ambiguous name exists; shown so a person can decide, never auto-matched. */
  ambiguousName: boolean;
}

export type ReasoningField = 'irreducible_need' | 'why' | 'inherited_assumptions' | 'non_negotiable_success' | 'human_decision';
export type ReasoningGap = { kind: 'unanswered'; field: ReasoningField } | { kind: 'open'; text: string };

export type ReportLabel = 'policy_clean' | 'needs_review' | 'blocked' | 'no_dependencies' | 'policy_unavailable' | 'catalog_unavailable';

export interface ReconciliationReport {
  schema: 'wecan.reconciliation/1.0';
  brief_id: string;
  generated_at: string;
  policy: { loaded: boolean; generated_at: string | null };
  catalog: { loaded: boolean; entries: number };
  label: ReportLabel;
  pieces: PieceRow[];
  reasoning_gaps: ReasoningGap[];
  /** The Workbench's completeness notes. Not policy. */
  completeness: { layer?: string; gift?: string; why: string }[];
  counts: Record<ReconcileStatus, number>;
}

export interface ReconcileInput {
  handoff: Handoff;
  catalog: CatalogItem[] | null;
  policy: { orgs: ExcludedOrg[]; signals?: ProviderSignals[]; generated_at?: string } | null;
  acknowledged?: ReadonlySet<string>;
  now?: Date;
}

const DEPENDENCY_ROLES: PieceRole[] = ['dependency', 'model_provider'];

/** Canonical form of an address for matching: lower case, no www., no query or fragment, no trailing slash or .git. */
export function canonicalUrl(u: string | null | undefined): string | null {
  if (!u) return null;
  try {
    const x = new URL(u);
    if (x.protocol !== 'https:' && x.protocol !== 'http:') return null;
    const path = x.pathname.replace(/\/+$/, '').replace(/\.git$/i, '');
    return (x.hostname.replace(/^www\./i, '') + path).toLowerCase();
  } catch {
    return null;
  }
}

function policyBlock(piece: HandoffPiece, orgs: ExcludedOrg[], signals: ProviderSignals[]): BlockReason | null {
  let url: URL;
  try { url = new URL(piece.url); } catch { return null; }
  const host = url.hostname.toLowerCase();
  if (host === 'github.com' || host === 'www.github.com') {
    const [owner, name] = url.pathname.split('/').filter(Boolean);
    if (owner) {
      const hit = matchGitHubOwner(owner, orgs);
      if (hit) return { by: 'owner', org: hit.org_key, owner };
    }
    const repo = owner && name ? `${owner}/${name.replace(/\.git$/i, '')}`.toLowerCase() : null;
    for (const o of orgs) {
      const dep = o.dependent_repos?.find((d) => d.repo.toLowerCase() === repo);
      if (dep) return { by: 'needs', org: o.key, needs: dep.needs };
    }
  }
  for (const s of signals) {
    for (const ep of [...(s.endpoints ?? []), ...(s.sites ?? [])]) {
      const e = ep.toLowerCase().split('/')[0]!;
      if (e && (host === e || host.endsWith('.' + e))) return { by: 'endpoint', org: s.key, host };
    }
  }
  return null;
}

function ruleBreaks(piece: HandoffPiece, rules: Handoff['rules']): PieceRow['rules'] {
  const f = piece.facts ?? {}, out: PieceRow['rules'] = [];
  if (rules.local_only && f.runs_locally === 'no') out.push('local_only');
  if (rules.open_only && f.openness === 'closed') out.push('open_only');
  if (rules.free_only && f.cost === 'paid') out.push('free_only');
  return out;
}

export function reconcile(input: ReconcileInput): ReconciliationReport {
  const { handoff } = input;
  const catalog = input.catalog ?? [];
  const orgs = input.policy?.orgs ?? [];
  const signals = input.policy?.signals ?? [];
  const ack = input.acknowledged ?? new Set<string>();

  // Indexes: canonical address → entries, lower-case name → entries.
  const byUrl = new Map<string, CatalogItem[]>();
  const byName = new Map<string, CatalogItem[]>();
  for (const it of catalog) {
    for (const u of [it.repo, it.registry, it.homepage]) {
      const c = canonicalUrl(u);
      if (c) byUrl.set(c, [...(byUrl.get(c) ?? []), it]);
    }
    const n = it.name.trim().toLowerCase();
    byName.set(n, [...(byName.get(n) ?? []), it]);
  }

  // parseHandoff refuses duplicate source_ids. This is a second line of defence for any caller that
  // builds a Handoff another way: a shared id can never be acknowledged, so it can never read as clean.
  const idCount = new Map<string, number>();
  for (const p of handoff.pieces) idCount.set(p.source_id, (idCount.get(p.source_id) ?? 0) + 1);
  const shared = (id: string) => (idCount.get(id) ?? 0) > 1;

  const pieces: PieceRow[] = handoff.pieces.map((p) => {
    const isDep = DEPENDENCY_ROLES.includes(p.role);
    const urlHits = [...new Set(byUrl.get(canonicalUrl(p.url) ?? '') ?? [])];
    const nameHits = byName.get(p.title.trim().toLowerCase()) ?? [];
    let item: CatalogItem | null = null, by: 'address' | 'name' = 'address';
    if (urlHits.length === 1) item = urlHits[0]!;
    else if (urlHits.length === 0 && nameHits.length === 1) { item = nameHits[0]!; by = 'name'; }
    const ambiguousName = !item && (urlHits.length > 1 || nameHits.length > 1);

    const statuses = new Set<ReconcileStatus>();
    let blocked: BlockReason | null = null;
    const rules = isDep ? ruleBreaks(p, handoff.rules) : [];

    if (!isDep) statuses.add('reference_only');
    else {
      blocked = policyBlock(p, orgs, signals);
      if (!blocked && item?.verification === 'blocked') blocked = { by: 'catalog', detail: item.blockedReason ?? null };
      // Safe only with its recipe, which a plan cannot carry.
      if (!blocked && item?.lockdownRecipe) blocked = { by: 'needs', org: 'openai', needs: 'openai' };
      if (blocked) statuses.add('blocked');
      if (!item) statuses.add('unmatched_dependency');
      else if (item.kind === 'dataset') statuses.add('reference_only'); // datasets never enter a stack
      else if (eligibleForStack(item)) {
        if (item.advisory) statuses.add('matched_advisory');
        // Not knowing what a tool needs is also something a person has to accept.
        const open = item.verification === 'under_review' || item.deps === 'none' || item.deps === 'partial';
        if (open) statuses.add('matched_under_review');
        if (!item.advisory && !open) statuses.add('matched_eligible');
      }
      if (rules.length) statuses.add('rule_conflict');
    }

    const ordered = STATUS_ORDER.filter((s) => statuses.has(s));
    const needsAck = !blocked && !!item && (statuses.has('matched_advisory') || statuses.has('matched_under_review') || (shared(p.source_id) && isDep));
    return {
      source_id: p.source_id,
      title: p.title,
      domain: displayDomain(p.url),
      role: p.role,
      status: ordered[0]!,
      also: ordered.slice(1),
      match: item ? { name: item.name, page: item.url, verification: item.verification ?? 'under_review', advisory: item.advisory ?? null, autoPickable: autoPickable(item), license: item.license ?? null, version: item.version ?? null, by } : null,
      blocked,
      rules,
      needsAck,
      acknowledged: needsAck && !shared(p.source_id) && ack.has(p.source_id),
      ambiguousName,
    };
  });

  const r = handoff.reasoning ?? {};
  const reasoning_gaps: ReasoningGap[] = [];
  const answered = (k: ReasoningField) => {
    if (k === 'human_decision' && (r.human_decision?.trim() || handoff.project.human_decision?.trim())) return true;
    const v = r[k];
    return Array.isArray(v) ? v.length > 0 : !!v?.trim();
  };
  for (const k of ['irreducible_need', 'why', 'inherited_assumptions', 'non_negotiable_success', 'human_decision'] as ReasoningField[]) if (!answered(k)) reasoning_gaps.push({ kind: 'unanswered', field: k });
  for (const q of r.open_questions ?? []) reasoning_gaps.push({ kind: 'open', text: q });

  const deps = pieces.filter((x) => DEPENDENCY_ROLES.includes(x.role) && x.status !== 'reference_only');
  const policyLoaded = !!input.policy && Array.isArray(input.policy.orgs) && input.policy.orgs.length > 0;
  const catalogLoaded = !!input.catalog && input.catalog.length > 0;
  let label: ReportLabel;
  if (!policyLoaded) label = 'policy_unavailable';
  else if (!catalogLoaded) label = 'catalog_unavailable';
  else if (deps.length === 0) label = 'no_dependencies';
  else if (deps.some((x) => x.status === 'blocked')) label = 'blocked';
  else if (deps.some((x) => x.status === 'unmatched_dependency' || (x.needsAck && !x.acknowledged))) label = 'needs_review';
  else label = 'policy_clean';

  const counts = Object.fromEntries([...STATUS_ORDER, 'reasoning_gap'].map((s) => [s, 0])) as Record<ReconcileStatus, number>;
  for (const x of pieces) counts[x.status]++;
  counts.reasoning_gap = reasoning_gaps.length;

  return {
    schema: 'wecan.reconciliation/1.0',
    brief_id: handoff.brief_id,
    generated_at: (input.now ?? new Date()).toISOString(),
    policy: { loaded: policyLoaded, generated_at: input.policy?.generated_at ?? null },
    catalog: { loaded: catalogLoaded, entries: catalog.length },
    label,
    pieces,
    reasoning_gaps,
    completeness: handoff.gaps ?? [],
    counts,
  };
}
