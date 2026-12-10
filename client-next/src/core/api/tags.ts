import { TagsApi, type TagPaging } from '@alfresco/js-api';
import { getApi } from './client';
import type { Page } from './nodes';

// Tags as ACS 26.1 answers (probed with non-admin users): the repository lower-cases a tag; GET /nodes/{id}/tags is
// paged; adding needs write access (403 otherwise); GET /tags filters through the search index, so a tag added
// seconds ago may be missing from it.

export const TAGS_PAGE_SIZE = 100;
export const TAG_SUGGESTIONS = 5;

export interface AppTag {
  id: string;
  /** As stored (lower case): untrusted, shown only as text. */
  tag: string;
}

export function mapTagPage(res: TagPaging, skipCount: number): Page<AppTag> {
  const items = (res.list?.entries ?? []).flatMap(({ entry }) => (entry ? [{ id: entry.id, tag: entry.tag }] : []));
  const p = res.list?.pagination;
  return { items, totalItems: p?.totalItems ?? items.length, hasMoreItems: !!p?.hasMoreItems, skipCount: p?.skipCount ?? skipCount };
}

const tags = () => new TagsApi(getApi());

/** `GET /nodes/{id}/tags`, a page at a time. */
export async function listNodeTags(nodeId: string, skipCount = 0): Promise<Page<AppTag>> {
  return mapTagPage(await tags().listTagsForNode(nodeId, { skipCount, maxItems: TAGS_PAGE_SIZE }), skipCount);
}

/** `POST /nodes/{id}/tags` with `[{"tag": …}]`; the answer is not needed (the list is read again). */
export const addTag = async (nodeId: string, tag: string): Promise<void> => {
  await tags().assignTagsToNode(nodeId, [{ tag }]);
};

export const removeTag = (nodeId: string, tagId: string): Promise<void> => tags().deleteTagFromNode(nodeId, tagId);

/**
 * The `where` that finds tags starting with what was typed, or null when nothing is left to look for. The text is cut at
 * the first quote, backslash or wildcard: it goes inside a quoted literal, and js-api's own `matching` does not escape.
 */
export function tagsStartingWith(text: string): string | null {
  const prefix = text.split(/['\\*?]/)[0].trim().toLowerCase();
  return prefix ? `(tag MATCHES ('${prefix}*'))` : null;
}

/** Existing tags starting with `text`, at most TAG_SUGGESTIONS (never all: installations have thousands). */
export async function findTags(text: string): Promise<AppTag[]> {
  const where = tagsStartingWith(text);
  if (!where) return [];
  const res = await tags().get<TagPaging>({ path: '/tags', queryParams: { where, maxItems: TAG_SUGGESTIONS } });
  return mapTagPage(res, 0).items;
}
