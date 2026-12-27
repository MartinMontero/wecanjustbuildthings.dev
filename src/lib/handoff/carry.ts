/**
 * What a checked Workbench plan may bring into Build Studio, and nothing else
 * (contract DECISIONS.md D3, D7 and D10).
 *
 *   - Words: the four fields the builder reads, edits and adopts in step 1. They
 *     end up in files an AI agent reads, so characters that hide or reorder text
 *     are removed here: what the builder sees is all there is.
 *   - Tools: catalog names only, and only pieces that passed the policy. A piece
 *     that needs the builder's OK carries only once it has it.
 *   - Everything else meant to be built on is listed as left out.
 */
import { STATUS_ORDER, type PieceRow, type ReconciliationReport } from './reconcile.ts';
import type { Handoff } from './schema.ts';
import type { SessionLeftOut } from '../build-session.ts';

export interface CarriedPlan {
  briefId: string;
  intent: { projectName: string; problem: string; goal: string; success: string };
  /** Catalog names, never titles from the brief. */
  tools: string[];
  /** Pieces meant to be built on that did not carry, most serious first. */
  leftOut: SessionLeftOut[];
}

/** Control characters (except a new line), and every character that shows nothing:
 *  zero-width, direction, variation, filler, blank and "tag" characters. */
const HIDDEN = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u2028-\u202E\u2800\uFFF9-\uFFFB\p{Default_Ignorable_Code_Point}]/gu;
const JOINER = /[\u200C\u200D]/;
const LETTER = /[\p{L}\p{M}]/u;
const LATIN = /\p{Script=Latin}/u;
/** Persian, Hindi and other scripts spell words with a joiner between two letters.
 *  A single one there is kept; anywhere else it only hides something. */
const spells = (s: string, at: number): boolean => {
  const near = [s.charAt(at - 1), s.charAt(at + 1)];
  return JOINER.test(s.charAt(at)) && near.every((c) => LETTER.test(c) && !LATIN.test(c));
};
const words = (s: string | undefined): string =>
  (s ?? '').replace(/\r\n?/g, '\n').replace(/\t/g, ' ').replace(HIDDEN, (c, at: number, all: string) => (spells(all, at) ? c : '')).trim();
const oneLine = (s: string): string => words(s).replace(/\s+/g, ' ');

const CARRIES = new Set<PieceRow['status']>(['matched_eligible', 'matched_advisory', 'matched_under_review']);

export function carries(p: PieceRow, report: ReconciliationReport): boolean {
  return report.policy.loaded && report.catalog.loaded && p.match !== null && CARRIES.has(p.status) && (!p.needsAck || p.acknowledged);
}

/** `names`: what Build Studio calls each entry, by catalog page (uniqueNames). */
export function carryPlan(handoff: Handoff, report: ReconciliationReport, names?: Map<string, string>): CarriedPlan {
  const tools = new Set<string>();
  const leftOut: SessionLeftOut[] = [];
  const checked = report.policy.loaded && report.catalog.loaded;
  for (const p of report.pieces) {
    if (p.status === 'reference_only') continue;
    if (carries(p, report)) tools.add(names?.get(p.match!.page) ?? p.match!.name);
    else leftOut.push({ title: oneLine(p.title), status: checked || p.status === 'blocked' ? p.status : 'unchecked' });
  }
  const rank = (l: SessionLeftOut) => (l.status === 'unchecked' ? STATUS_ORDER.length : STATUS_ORDER.indexOf(l.status));
  leftOut.sort((a, b) => rank(a) - rank(b));
  return {
    briefId: handoff.brief_id,
    intent: {
      projectName: oneLine(handoff.project.name),
      problem: words(handoff.project.goal),
      goal: words(handoff.reasoning?.why),
      success: words(handoff.project.success_definition),
    },
    tools: [...tools],
    leftOut,
  };
}
