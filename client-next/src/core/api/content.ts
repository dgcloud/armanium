import type { RenditionStatus } from '../preview/previewPlan';
import { apis, httpStatus } from './client';

/** Content URL of a document; `attachment` makes the browser download instead of display. */
export const contentUrl = (nodeId: string, attachment = false): string =>
  apis.content.getContentUrl(nodeId, attachment);

/** The `doclib` rendition (small preview image). May 404 if the repository has not created it. */
export const thumbnailUrl = (nodeId: string): string => apis.content.getRenditionUrl(nodeId, 'doclib', false);

/** Inline content URL of a rendition (e.g. `pdf`, `imgpreview`). */
export const renditionUrl = (nodeId: string, renditionId: string): string =>
  apis.content.getRenditionUrl(nodeId, renditionId, false);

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
