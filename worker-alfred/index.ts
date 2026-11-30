/**
 * alfred.wecanjustbuildthings.dev — the official Alfred product/download page.
 *
 * A deliberately tiny Worker: the site is fully static (plain HTML/CSS/JS in
 * ../alfred-site), served assets-first by the Workers Static Assets layer. The
 * Worker itself exists only for the CSP Report-Only sink, mirroring the main
 * site's soak discipline (src/lib/security-headers.ts): the hash-based CSP
 * ships Report-Only, violations are whitelisted/summarised and logged to
 * Workers Logs, and flipping to enforce is an owner decision — never automatic.
 *
 * The summariser below is a self-contained copy of `summariseCspReport` from
 * src/lib/security-headers.ts (that module is bundled into the MAIN worker and
 * cannot be imported across deploy units). Keep the whitelisted-fields logic
 * logically in sync; the body cap and never-throw invariant must hold here.
 *
 * Invocation model (mirrors the main worker's wrangler.jsonc):
 *   - run_worker_first covers ONLY /api/*, so the report sink is reachable.
 *   - Everything else is assets-first; genuine misses get the asset layer's
 *     404 page (not_found_handling in wrangler.alfred.jsonc) and never reach
 *     this code — which is exactly what keeps _headers applied to every page.
 */
export const CSP_REPORT_PATH = '/api/csp-report';
const CSP_REPORT_MAX_BYTES = 8192;
const CSP_FIELD_MAX = 300;

const truncField = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value.slice(0, CSP_FIELD_MAX) : undefined;

interface CspReportSummary {
  documentUri?: string;
  effectiveDirective?: string;
  blockedUri?: string;
  sourceFile?: string;
  lineNumber?: number;
  disposition?: string;
}

export function summariseCspReport(rawBody: string): CspReportSummary | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawBody);
  } catch {
    return null;
  }
  const report = (parsed as { 'csp-report'?: Record<string, unknown> } | null)?.['csp-report'];
  if (!report || typeof report !== 'object') return null;
  const line = report['line-number'];
  const summary: CspReportSummary = {
    documentUri: truncField(report['document-uri']),
    effectiveDirective: truncField(report['effective-directive'] ?? report['violated-directive']),
    blockedUri: truncField(report['blocked-uri']),
    sourceFile: truncField(report['source-file']),
    lineNumber: typeof line === 'number' ? line : undefined,
    disposition: truncField(report['disposition']),
  };
  return Object.values(summary).some((value) => value !== undefined) ? summary : null;
}

async function cspReportHandler(request: Request): Promise<Response> {
  try {
    const declaredBytes = Number(request.headers.get('content-length') ?? '0');
    if (!Number.isFinite(declaredBytes) || declaredBytes > CSP_REPORT_MAX_BYTES) {
      return new Response(null, { status: 204 });
    }
    const raw = (await request.text()).slice(0, CSP_REPORT_MAX_BYTES);
    const summary = summariseCspReport(raw);
    if (summary) console.warn('[csp-report]', JSON.stringify(summary));
  } catch {
    /* ignore malformed reports */
  }
  return new Response(null, { status: 204 });
}

interface Env {
  ASSETS: { fetch(request: Request): Promise<Response> };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === CSP_REPORT_PATH && request.method === 'POST') {
      return cspReportHandler(request);
    }
    return env.ASSETS.fetch(request);
  },
};
