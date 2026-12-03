import type { Comment } from '@alfresco/js-api';
import { apis } from './client';
import type { Page } from './nodes';

export const COMMENTS_PAGE_SIZE = 10;

/**
 * A comment on a document or folder. Checked on ACS 26.1: GET /nodes/{id}/comments is paged, newest
 * first; each entry carries `canEdit`/`canDelete` for the signed-in user and `edited`. The content is
 * stored as sent (comments from other clients may hold HTML); empty content is 400, a consumer gets 403
 * for add, edit and delete; a deleted comment is 404.
 */
export interface AppComment {
  id: string;
  /** As stored: untrusted, shown only as text (see `commentText`). */
  content: string;
  author: string;
  authorId: string;
  /** ISO 8601, null when the server sent nothing. */
  createdAt: string | null;
  edited: boolean;
  canEdit: boolean;
  canDelete: boolean;
}

const iso = (at: unknown) => (at ? (at instanceof Date ? at.toISOString() : String(at)) : null);

function mapComment(c: Comment): AppComment {
  return {
    id: c.id,
    content: c.content ?? '',
    author: c.createdBy?.displayName ?? c.createdBy?.id ?? '',
    authorId: c.createdBy?.id ?? '',
    createdAt: iso(c.createdAt),
    edited: !!c.edited,
    canEdit: !!c.canEdit,
    canDelete: !!c.canDelete,
  };
}

export async function listComments(nodeId: string, skipCount = 0, maxItems = COMMENTS_PAGE_SIZE): Promise<Page<AppComment>> {
  const res = await apis.comments.listComments(nodeId, { skipCount, maxItems });
  const entries = res.list?.entries ?? [];
  const pagination = res.list?.pagination;
  return {
    items: entries.flatMap((e) => (e.entry ? [mapComment(e.entry)] : [])),
    totalItems: pagination?.totalItems ?? entries.length,
    hasMoreItems: pagination?.hasMoreItems ?? false,
    skipCount: pagination?.skipCount ?? skipCount,
  };
}

export const addComment = async (nodeId: string, content: string) =>
  mapComment((await apis.comments.createComment(nodeId, { content })).entry);

export const updateComment = async (nodeId: string, commentId: string, content: string) =>
  mapComment((await apis.comments.updateComment(nodeId, commentId, { content })).entry);

export const deleteComment = (nodeId: string, commentId: string) => apis.comments.deleteComment(nodeId, commentId);
