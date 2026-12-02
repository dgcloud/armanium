// Pure preview decisions: no browser or API imports, so Vitest runs them in Node.

/** What to show for a document: a viewer, fed by its content or by a rendition. */
export interface PreviewPlan {
  viewer: 'pdf' | 'image';
  /** Rendition id; absent means the document's own content. */
  rendition?: 'pdf' | 'imgpreview';
}

// Formats every current browser can display in <img>.
const BROWSER_IMAGES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp', 'image/svg+xml', 'image/bmp']);

export function previewPlan(node: { mimeType: string | null }): PreviewPlan {
  const mime = node.mimeType ?? '';
  if (mime === 'application/pdf') return { viewer: 'pdf' };
  if (BROWSER_IMAGES.has(mime)) return { viewer: 'image' };
  if (mime.startsWith('image/')) return { viewer: 'image', rendition: 'imgpreview' };
  return { viewer: 'pdf', rendition: 'pdf' };
}

/** `unsupported`: the repository cannot make this rendition for the document (404/400). */
export type RenditionStatus = 'CREATED' | 'NOT_CREATED' | 'unsupported';

export interface RenditionDeps {
  getStatus: () => Promise<RenditionStatus>;
  /** Asks the repository to create the rendition; resolves when the request is accepted. */
  request: () => Promise<void>;
  sleep: (ms: number) => Promise<void>;
}

/** Waits between status checks: 0.5 s growing by half each time, at most 4 s, about 30 s in all. */
export const POLL_DELAYS = (() => {
  const delays: number[] = [];
  for (let d = 500, total = 0; total < 30_000; total += d, d = Math.min(4000, Math.round(d * 1.5))) delays.push(d);
  return delays;
})();

/**
 * Resolves `ready` once the rendition exists, `unavailable` when it cannot be made, the request
 * fails or it is still missing after the last poll. Throws only if a dependency throws on purpose
 * to abort (e.g. `sleep` rejecting on unmount); other status errors count as unavailable.
 */
export async function waitForRendition(
  { getStatus, request, sleep }: RenditionDeps,
  delays: readonly number[] = POLL_DELAYS,
): Promise<'ready' | 'unavailable'> {
  const status = await getStatus().catch(() => 'unsupported' as const);
  if (status === 'CREATED') return 'ready';
  if (status === 'unsupported') return 'unavailable';
  try {
    await request();
  } catch {
    return 'unavailable';
  }
  for (const delay of delays) {
    await sleep(delay);
    const next = await getStatus().catch(() => 'unsupported' as const);
    if (next === 'CREATED') return 'ready';
    if (next === 'unsupported') return 'unavailable';
  }
  return 'unavailable';
}
