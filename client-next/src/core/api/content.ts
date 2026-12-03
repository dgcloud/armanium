import type { RenditionStatus } from '../preview/previewPlan';
import { apis, httpStatus } from './client';

/**
 * `stamp` (e.g. the node's modifiedAt) makes the URL change with the content. Checked on ACS 26.1: a
 * rendition is served with `max-age=31536000` under the same URL after a new version (status stays
 * CREATED), so without it the browser shows the old preview or thumbnail. The server ignores the parameter.
 */
const stamped = (url: string, stamp?: string | null) => (stamp ? `${url}&v=${encodeURIComponent(stamp)}` : url);

/** Content URL of a document; `attachment` makes the browser download instead of display. */
export const contentUrl = (nodeId: string, attachment = false, stamp?: string | null): string =>
  stamped(apis.content.getContentUrl(nodeId, attachment), stamp);

/** The `doclib` rendition (small preview image). May 404 if the repository has not created it. */
export const thumbnailUrl = (nodeId: string, stamp?: string | null): string =>
  stamped(apis.content.getRenditionUrl(nodeId, 'doclib', false), stamp);

/** Inline content URL of a rendition (e.g. `pdf`, `imgpreview`). */
export const renditionUrl = (nodeId: string, renditionId: string, stamp?: string | null): string =>
  stamped(apis.content.getRenditionUrl(nodeId, renditionId, false), stamp);

/** 404/400 mean the rendition does not apply to this mimetype (e.g. `pdf` for a video). */
export async function getRenditionStatus(nodeId: string, renditionId: string): Promise<RenditionStatus> {
  try {
    const res = await apis.renditions.getRendition(nodeId, renditionId);
    return res.entry.status === 'CREATED' ? 'CREATED' : 'NOT_CREATED';
  } catch (error) {
    if ([400, 404].includes(httpStatus(error) ?? 0)) return 'unsupported';
    throw error;
  }
}

/** Asks for the rendition to be created (asynchronous, 202). 409: already requested or created. */
export async function requestRendition(nodeId: string, renditionId: string): Promise<void> {
  try {
    await apis.renditions.createRendition(nodeId, { id: renditionId });
  } catch (error) {
    if (httpStatus(error) !== 409) throw error;
  }
}
