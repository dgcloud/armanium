import { isSiteLibrary } from '../api/location';
import type { AppComment } from '../api/comments';
import type { PermissionNode } from '../actions/permissions';

/**
 * Whether a lock lets `userId` add, edit or delete comments on the node: only under the user's own write
 * lock, never on a read-only lock, a checked-out original or a working copy. Checked on ACS 26.1: another
 * user's lock (also a checked-out original) answers 409 and a working copy 409 for everyone; the holder of a
 * write lock may comment (201), the holder of a read-only lock or of their own checked-out original only
 * when the node already has comments (201; 409 when it has none). The client is stricter on purpose:
 * one rule for all changes to a locked document (see `can`).
 */
const lockAllowsComments = (node: PermissionNode, userId: string | null): boolean =>
  !node.workingCopy && !node.checkedOut &&
  (!node.isLocked || (node.lockType === 'WRITE_LOCK' && userId !== null && node.lockOwner === userId));

/**
 * Whether the user may add a comment to the node. Checked on ACS 26.1: a consumer (no `update` in
 * allowableOperations) gets 403, a collaborator or manager may comment on documents and folders.
 * The repository has no operation for commenting, so `update` stands for it; see `lockAllowsComments`.
 */
export const mayComment = (node: PermissionNode, userId: string | null): boolean =>
  !isSiteLibrary(node) && node.allowableOperations.includes('update') && lockAllowsComments(node, userId);

export type CommentAction = 'edit' | 'delete';

/**
 * What the user may do with one comment: what the repository says for it (`canEdit`, `canDelete`), and
 * nothing while a lock refuses comments (see `lockAllowsComments`).
 */
export const commentActions = (comment: Pick<AppComment, 'canEdit' | 'canDelete'>, node: PermissionNode, userId: string | null): CommentAction[] =>
  !lockAllowsComments(node, userId) ? [] : [
    ...(comment.canEdit ? (['edit'] as const) : []),
    ...(comment.canDelete ? (['delete'] as const) : []),
  ];

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

/**
 * The comment as plain text. Comments written by other clients are HTML (`<p>…</p>`): their tags are
 * dropped (paragraphs and line breaks become new lines) and entities decoded. Anything else is shown
 * as written, so a "<" typed here stays. The result is only ever rendered as text, never as markup.
 */
export function commentText(content: string): string {
  if (!/^\s*<(p|div|br|span|ul|ol|b|i|strong|em)\b/i.test(content)) return content;
  return content
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|li)>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
      if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? m;
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
    })
    .trim();
}
