// Pure check-out decisions: no browser or API imports, so Vitest runs them in Node.
import { can, type PermissionNode } from '../actions/permissions';
import type { AppNode } from '../api/nodes';

export type CheckoutNode = PermissionNode & Pick<AppNode, 'isFile' | 'checkedOut' | 'workingCopy' | 'workingCopyOwner' | 'aspectNames'>;

/**
 * The signed-in user; `isAdmin` is the repository administrator (people/-me- `capabilities.isAdmin`).
 * `linked`: the other half of the node's check-out (see `getLinkedNode`), when it has been read.
 */
export interface CheckoutUser {
  id: string | null;
  isAdmin?: boolean;
  linked?: Pick<AppNode, 'allowableOperations'> | null;
}

/** Set by the OnlyOffice plugin while a document is open in its editor; it can stay on after the lock has expired. */
export const EDITING_ONLINE_ASPECT = 'od:editingInOnlyofficeDocs';

/**
 * Where a document stands: `locked` is a lock only (no working copy), `editingOnline` a lock the OnlyOffice
 * plugin holds while the document is open in its editor (the plugin releases it itself), `checkedOut` the
 * original of a working copy, `workingCopy` the copy itself. Decided by `isLocked` and the aspects: an expired
 * lock keeps cm:lockable, its properties and the plugin's aspect with `isLocked` false, and a working copy is
 * never told by its name.
 */
export type CheckoutState = 'none' | 'locked' | 'editingOnline' | 'checkedOut' | 'workingCopy';

export function checkoutState(node: CheckoutNode): CheckoutState {
  if (node.workingCopy) return 'workingCopy';
  if (node.checkedOut) return 'checkedOut';
  if (!node.isLocked) return 'none';
  return node.aspectNames.includes(EDITING_ONLINE_ASPECT) ? 'editingOnline' : 'locked';
}

/**
 * Who may release a lock or a working copy: its owner, a repository administrator, or whoever has
 * `updatePermissions` on the node (a site manager, the node's owner). Checked on ACS 26.1 for unlock on a
 * locked node, and for check-in and cancel on the working copy: the repository allows exactly these.
 * On a checked-out original `updatePermissions` says nothing (its node owner gets 403): the working
 * copy's operations decide, so cancelling from the original needs it read (`user.linked`).
 */
const mayRelease = (owner: string | null, operations: string[] | undefined, user: CheckoutUser) =>
  !!user.isAdmin || (user.id !== null && owner === user.id) || !!operations?.includes('updatePermissions');

/** Check out (lock only, or with a working copy): a document the user may change that is in none of the states. */
export const mayCheckOut = (node: CheckoutNode, user: CheckoutUser): boolean =>
  node.isFile && checkoutState(node) === 'none' && can(node, 'update', user.id);

/** Unlock a lock-only document (whatever the lock type): see `mayRelease`. Never one open in the online editor: the plugin releases that lock itself. */
export const mayUnlock = (node: CheckoutNode, user: CheckoutUser): boolean =>
  checkoutState(node) === 'locked' && mayRelease(node.lockOwner, node.allowableOperations, user);

/** Check in a working copy (cm:workingCopyOwner is its owner): see `mayRelease`. */
export const mayCheckIn = (node: CheckoutNode, user: CheckoutUser): boolean =>
  checkoutState(node) === 'workingCopy' && mayRelease(node.workingCopyOwner, node.allowableOperations, user);

/**
 * Cancel a check-out, from the working copy (as Check in) or from the original: the one who checked out
 * (its lock owner), an administrator, or who has `updatePermissions` on the working copy.
 */
export const mayCancelCheckOut = (node: CheckoutNode, user: CheckoutUser): boolean => {
  const state = checkoutState(node);
  if (state === 'workingCopy') return mayCheckIn(node, user);
  return state === 'checkedOut' && mayRelease(node.lockOwner, user.linked?.allowableOperations, user);
};

/**
 * Delete a working copy that may have lost its original: offered only after check-in or cancel answered 5xx
 * and the repository then showed the working copy still there with no original found (see `settleRelease`),
 * never from the link lookup alone. An empty lookup does not prove the original deleted (ACS 26.1 answers the
 * same when the user may not read it), so the offer is worded as a condition. Needs `delete` on it.
 */
export const mayDeleteWorkingCopy = (copy: CheckoutNode): boolean =>
  checkoutState(copy) === 'workingCopy' && copy.allowableOperations.includes('delete');
