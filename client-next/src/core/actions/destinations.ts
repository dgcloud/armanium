import type { AppNode } from '../api/nodes';
import { can } from './permissions';

export type FilingMode = 'copy' | 'move';

/** Why a folder cannot take the items: no permission to add there, or (where it would make no sense) it is part of what is filed. */
export type DestinationProblem = 'noPermission' | 'itself' | 'inside' | 'current';

/**
 * Whether `target` may receive `sources`. Copy needs `create` on the target, move also `delete` on
 * every source (checked before the dialog opens). Neither goes to the folder the items are in now
 * (copy: the name is always taken there, 409; move: nothing would change). A move never goes into a
 * moved folder or below it (the repository refuses, 400); a copy may (the repository allows it).
 * `ancestorIds` are the target's ancestors as the caller knows them: folder lists carry no path, so
 * the picker tree passes the folders it expanded to reach the target.
 */
export function destinationProblem(target: AppNode, sources: AppNode[], mode: FilingMode, userId: string | null, ancestorIds: string[] = []): DestinationProblem | null {
  const above = [...ancestorIds, ...target.pathElements.map((e) => e.id)];
  if (mode === 'move' && sources.some((s) => s.id === target.id)) return 'itself';
  if (mode === 'move' && sources.some((s) => above.includes(s.id))) return 'inside';
  if (sources.some((s) => s.parentId === target.id)) return 'current';
  if (!can(target, 'create', userId)) return 'noPermission';
  return null;
}
