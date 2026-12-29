/**
 * link.ts — takes a Workbench plan out of a link (contract DECISIONS.md D11).
 *
 * The data comes from the address bar, so anyone could have written it. This
 * only turns it back into text, within limits. parseHandoff() then treats that
 * text like any file from a stranger.
 *
 * No network, no page, no storage. It never throws.
 */
import { HANDOFF_LIMITS } from './schema.ts';

export const LINK_LIMITS = { maxChars: 16_000, maxBytes: HANDOFF_LIMITS.maxBytes } as const;

export type LinkProblem = 'unreadable' | 'too_big' | 'version' | 'unsupported';

/** Reads a stream to its end. Gives up, with null, as soon as it passes maxBytes. */
export async function unpack(stream: ReadableStream<Uint8Array>, maxBytes: number): Promise<Uint8Array | null> {
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > maxBytes) { reader.cancel().catch(() => {}); return null; }
    chunks.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const c of chunks) { all.set(c, at); at += c.length; }
  return all;
}

const inflate = (bytes: Uint8Array<ArrayBuffer>) => unpack(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')), LINK_LIMITS.maxBytes);

/** `data` is everything after `#plan=` in the address. */
export async function readPlanLink(data: string): Promise<{ ok: true; text: string } | { ok: false; problem: LinkProblem }> {
  const no = (problem: LinkProblem) => ({ ok: false, problem }) as const;
  if (data.length > LINK_LIMITS.maxChars) return no('too_big');
  if (!data.startsWith('1.')) return no(/^\d+\./.test(data) ? 'version' : 'unreadable');
  const packed = data.slice(2);
  if (!/^[A-Za-z0-9_-]+$/.test(packed)) return no('unreadable');

  try { new DecompressionStream('deflate-raw'); } catch { return no('unsupported'); }
  try {
    const bytes = Uint8Array.from(atob(packed.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
    const out = await inflate(bytes);
    if (!out) return no('too_big');
    // Some engines ignore bytes after the end. If it still opens without its last byte, it had extra.
    if (await inflate(bytes.subarray(0, -1)).then(() => true, () => false)) return no('unreadable');
    return { ok: true, text: new TextDecoder('utf-8', { fatal: true }).decode(out) };
  } catch {
    return no('unreadable');
  }
}
