import { isBrowseRoot } from '../api/location';
import type { AppNode } from '../api/nodes';

/** `create`: add children to a folder; `update`: rename or edit; `delete`: move to the trashcan. */
export type Operation = 'create' | 'update' | 'delete';

export type PermissionNode = Pick<
  AppNode,
  'name' | 'isFolder' | 'allowableOperations' | 'isLocked' | 'lockOwner' | 'lockType' | 'pathElements'
> & Partial<Pick<AppNode, 'id' | 'workingCopy' | 'checkedOut'>>;

/**
 * Whether `userId` may do `op` to the node; every action that changes something asks this.
 * The repository's `allowableOperations` reflect permissions only: on a locked node it still lists
 * update and delete, and the change is refused (409). Only the lock owner's own write lock allows
 * changes; a read-only lock (e.g. a checked-out original) refuses them even to its owner.
 * A working copy is changed only by checking it in (the repository would allow more: renaming it
 * renames the original at check-in, deleting it cancels the check-out), so nothing is offered on it.
 */
export function can(node: PermissionNode, op: Operation, userId: string | null): boolean {
  if (op === 'create' && !node.isFolder) return false;
  if (op !== 'create' && isBrowseRoot(node)) return false;
  if (!node.allowableOperations.includes(op) || node.workingCopy) return false;
  return !node.isLocked || (node.lockType === 'WRITE_LOCK' && userId !== null && node.lockOwner === userId);
}
