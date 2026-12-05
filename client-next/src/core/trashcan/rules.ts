import { errorSummary } from '../api/client';
import type { PathElement } from '../api/nodes';
import { writeError } from '../actions/errors';

/** The items whose name contains `term`, in any letter case; all of them for an empty term. */
export function filterByName<T extends { name: string }>(items: T[], term: string): T[] {
  const wanted = term.trim().toLowerCase();
  return wanted ? items.filter((i) => i.name.toLowerCase().includes(wanted)) : items;
}

/**
 * The items once each, the first occurrence kept. The list is paged by offset on a newest-first list, so an item deleted
 * meanwhile pushes the last item of a page onto the next one.
 */
export function uniqueById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((i) => !seen.has(i.id) && !!seen.add(i.id));
}

/**
 * Where a deleted item was, as text: the path of its original folder, starting at the site's title inside a site.
 * `crumbs` end with the item itself (see `useNodeLocation`); empty when its folder is gone.
 */
export const locationText = (crumbs: PathElement[]): string => crumbs.slice(0, -1).map((c) => c.name).join(' / ');

/** The folder the item was in: the last name of its location. */
export const folderName = (crumbs: PathElement[]): string => crumbs.at(-2)?.name ?? '';

export type TrashError = 'conflict' | 'noFolder' | 'gone' | 'forbidden' | 'network' | 'failed';

/**
 * Why a restore or a permanent delete was refused. Checked on ACS 26.1: 409 is a name taken in the target; 404 is
 * either "Invalid parent id" (the original folder, or the chosen one, is gone) or "The entity with id … was not
 * found" (the item is not in the trashcan any more); 403 is another user's item or no right to add to the target.
 */
export function trashError(error: unknown): TrashError {
  const kind = writeError(error);
  if (kind === 'duplicate') return 'conflict';
  if (kind === 'notFound') return /invalid parent/i.test(errorSummary(error)) ? 'noFolder' : 'gone';
  if (kind === 'forbidden' || kind === 'network') return kind;
  return 'failed';
}
