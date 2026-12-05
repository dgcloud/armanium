import { useMutation, useQueryClient, type InfiniteData, type QueryClient } from '@tanstack/react-query';
import type { FavouriteItem } from '../api/favorites';
import { deletePermanently } from '../api/trashcan';
import { changeAspects, createFolder, deleteNode, restoreNode, updateProperties, type AppNode, type FolderFields, type Page } from '../api/nodes';
import { changePermissions, type PermissionChange } from '../api/permissions';
import { queryKeys } from '../hooks/queries';
import { beginRestore, restoreSession } from './restoring';
import { favouritesAfterDelete, isAtOrBelow, mapPages, pagesContain, removeFromPages, renamed } from './cache';

// Caches are changed only after the repository said yes, so a refusal leaves nothing half-updated.
// Search results are marked stale but not refetched: the index lags behind, a refetch could bring
// a deleted hit back. They load again on the next search.

type Pages = InfiniteData<Page<AppNode>>;

const markSearchStale = (qc: QueryClient) => qc.invalidateQueries({ queryKey: queryKeys.search(), refetchType: 'none' });

/** Refetches every children list that shows the node. */
const refetchListsWith = (qc: QueryClient, id: string) =>
  qc.invalidateQueries({ queryKey: queryKeys.allChildren(), predicate: (q) => pagesContain(q.state.data as Pages | undefined, id) });

/**
 * After a refusal (permission changed, node gone or locked meanwhile): the node and every list
 * showing it load again, so the offered actions match the repository.
 */
export const refreshNode = (qc: QueryClient, node: AppNode) =>
  Promise.all([
    qc.invalidateQueries({ queryKey: queryKeys.node(node.id) }),
    refetchListsWith(qc, node.id),
    node.parentId && qc.invalidateQueries({ queryKey: queryKeys.childLists(node.parentId, node.isFolder ? 'folders' : 'files') }),
  ]);

/**
 * After a new version or a revert: the node (version, size, modified, and the name a revert may bring
 * back), every list showing it and its version history load again; search results are marked stale.
 */
/**
 * After a new version or a revert. The previews' renditions are checked again: the repository
 * re-creates them for the new content (status NOT_CREATED for a moment, checked on ACS 26.1).
 */
export const refreshVersions = (qc: QueryClient, node: AppNode) =>
  Promise.all([
    refreshNode(qc, node),
    qc.invalidateQueries({ queryKey: queryKeys.versions(node.id) }),
    qc.resetQueries({ queryKey: ['rendition', node.id] }),
    markSearchStale(qc),
  ]);

/**
 * After a lock, unlock, check-out, check-in or cancel: the node, the other half of its check-out
 * (`otherId`, e.g. a working copy that is gone now) and every list showing them, the folder's documents
 * (a working copy appears or goes), all check-out links, the versions and previews (a check-in adds a
 * version); search results are marked stale.
 */
export const refreshCheckout = (qc: QueryClient, node: AppNode, otherId?: string) =>
  Promise.all([
    refreshVersions(qc, node),
    otherId && qc.invalidateQueries({ queryKey: queryKeys.node(otherId) }),
    otherId && refetchListsWith(qc, otherId),
    qc.invalidateQueries({ queryKey: queryKeys.linked() }),
  ]);

export function useCreateFolder() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ parent, fields }: { parent: AppNode; fields: FolderFields }) => createFolder(parent.id, fields),
    onSuccess: async (node, { parent }) => {
      qc.setQueryData(queryKeys.node(node.id), node);
      void markSearchStale(qc);
      // Waits for the lists (and tree) to hold the folder, so it can be focused.
      await qc.invalidateQueries({ queryKey: queryKeys.childLists(parent.id, 'folders') });
    },
  });
}

/** The node's new name, and the paths (breadcrumbs) of everything below it, wherever they are cached. */
function cacheRename(qc: QueryClient, id: string, name: string) {
  qc.setQueriesData<AppNode>({ queryKey: queryKeys.nodes() }, (old) => old && renamed(old, id, name));
  qc.setQueriesData<Pages>({ queryKey: queryKeys.allChildren() }, (old) => old && mapPages(old, (n) => renamed(n, id, name)));
  qc.setQueriesData<Pages>({ queryKey: queryKeys.allSearchResults() }, (old) => old && mapPages(old, (n) => renamed(n, id, name)));
  qc.setQueryData<InfiniteData<Page<FavouriteItem>>>(queryKeys.favourites(), (old) => old && {
    ...old,
    pages: old.pages.map((p) => ({ ...p, items: p.items.map((f) => (f.id === id ? { ...f, name } : f)) })),
  });
}

/**
 * Saves the name and properties in one request; then the node shows the saved values everywhere: the
 * panel, the document page and every list showing it (refetched), the paths below a renamed folder.
 */
export function useSaveProperties() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ node, change }: { node: AppNode; change: { name?: string; properties?: Record<string, unknown> } }) => updateProperties(node.id, change),
    onSuccess: async (saved, { node, change }) => {
      if (change.name !== undefined) cacheRename(qc, node.id, change.name);
      await cacheSaved(qc, saved);
    },
  });
}

/** The node as the repository answered a change, everywhere it shows. */
async function cacheSaved(qc: QueryClient, saved: AppNode) {
  // The answer has no isFavorite (it was not asked for).
  qc.setQueryData<AppNode>(queryKeys.node(saved.id), (old) => ({ ...saved, ...(old?.isFavorite !== undefined && { isFavorite: old.isFavorite }) }));
  void markSearchStale(qc);
  await refreshNode(qc, saved);
}

/** Adds and removes aspects (see `changeAspects`); the Properties tab then shows or hides their groups. */
export function useChangeAspects() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ node, add, remove }: { node: AppNode; add: string[]; remove: string[] }) => changeAspects(node.id, add, remove),
    onSuccess: (saved) => cacheSaved(qc, saved),
  });
}

/** One change of the node's permissions (see `changePermissions`); the node then shows them as the repository answered. */
export function useChangePermissions() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ node, change }: { node: AppNode; change: PermissionChange }) => changePermissions(node.id, change),
    onSuccess: (saved) => {
      // Everything below inherits the change: its permissions and allowed actions load again when shown.
      const below = (n: AppNode | undefined) => !!n?.pathElements.some((e) => e.id === saved.id);
      void qc.invalidateQueries({ queryKey: queryKeys.nodes(), predicate: (q) => below(q.state.data as AppNode | undefined) });
      void qc.invalidateQueries({
        queryKey: queryKeys.allChildren(),
        predicate: (q) => q.queryKey[1] === saved.id || below(qc.getQueryData<AppNode>(queryKeys.node(q.queryKey[1] as string))),
      });
      return cacheSaved(qc, saved);
    },
  });
}

export function useDeleteNode() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (node: AppNode) => deleteNode(node.id),
    onSuccess: async (_data, node) => {
      const lists = qc.getQueriesData<Pages>({ queryKey: queryKeys.allChildren() }).filter(([, data]) => pagesContain(data, node.id));
      qc.setQueriesData<Pages>({ queryKey: queryKeys.allChildren() }, (old) => old && removeFromPages(old, node.id));
      qc.setQueriesData<Pages>({ queryKey: queryKeys.allSearchResults() }, (old) => old && removeFromPages(old, node.id));
      void markSearchStale(qc);
      // Gone, with everything below it; a view still showing it is left first, so no refetch now.
      void qc.invalidateQueries({
        queryKey: queryKeys.nodes(),
        predicate: (q) => !!q.state.data && isAtOrBelow(q.state.data as AppNode, node.id),
        refetchType: 'none',
      });
      const favourites = qc.getQueryData<InfiniteData<Page<FavouriteItem>>>(queryKeys.favourites());
      const next = favourites && favouritesAfterDelete(favourites, node.id, node.isFavorite ?? qc.getQueryData<AppNode>(queryKeys.node(node.id))?.isFavorite);
      if (next === 'reload') void qc.invalidateQueries({ queryKey: queryKeys.favourites() });
      else if (next !== favourites) qc.setQueryData(queryKeys.favourites(), next);
      void qc.invalidateQueries({ queryKey: queryKeys.trash() });
      // Totals and the paging offsets of the lists it was in.
      await Promise.all(lists.map(([queryKey]) => qc.invalidateQueries({ queryKey, exact: true })));
    },
  });
}

/**
 * Restores a deleted node, to where it was or into `targetParentId`, and reloads where it shows (Undo and the
 * trashcan page). A plain function, not a hook: Undo outlives the dialog that deleted the node. The item leaves the
 * trashcan list at once; the list is then read again, as the offsets of its later pages moved.
 */
export async function restoreAndRefresh(qc: QueryClient, node: AppNode, targetParentId?: string): Promise<AppNode> {
  // Callers check `isRestoring` first and ignore a second attempt; the item is busy until everything below is done.
  const end = beginRestore(node.id);
  const session = restoreSession();
  try {
    return await restoreAndReload(qc, node, targetParentId, session);
  } finally {
    end();
  }
}

async function restoreAndReload(qc: QueryClient, node: AppNode, targetParentId: string | undefined, session: number): Promise<AppNode> {
  const restored = await restoreNode(node.id, targetParentId);
  // The session ended meanwhile (the cache is another user's now): nothing to refresh.
  if (session !== restoreSession()) return restored;
  void markSearchStale(qc);
  void qc.invalidateQueries({ queryKey: queryKeys.nodes(), predicate: (q) => !!q.state.data && isAtOrBelow(q.state.data as AppNode, node.id) });
  void qc.invalidateQueries({ queryKey: queryKeys.favourites() });
  leaveTrash(qc, node.id);
  // The trashcan list has no parent in its entries: the answer tells where the node went.
  const parentId = restored.parentId ?? node.parentId;
  if (parentId) await qc.invalidateQueries({ queryKey: queryKeys.childLists(parentId, node.isFolder ? 'folders' : 'files') });
  return restored;
}

/** Deletes a node from the trashcan for good. */
export async function deleteForever(qc: QueryClient, node: AppNode): Promise<void> {
  await deletePermanently(node.id);
  leaveTrash(qc, node.id);
}

/** The item is no longer in the trashcan: off the list now, and the list is read again. */
function leaveTrash(qc: QueryClient, id: string) {
  qc.setQueriesData<Pages>({ queryKey: queryKeys.trash() }, (old) => old && removeFromPages(old, id));
  void qc.invalidateQueries({ queryKey: queryKeys.trash() });
}

/**
 * After a copy or move (all of a batch, whatever failed): the destination's lists and tree branch,
 * for a move also the folders the items came from and the moved items with everything below them
 * (their paths changed). Search results are marked stale.
 */
export async function refreshAfterFiling(qc: QueryClient, sources: AppNode[], targetId: string, moved: boolean): Promise<void> {
  void markSearchStale(qc);
  if (moved) {
    void qc.invalidateQueries({
      queryKey: queryKeys.nodes(),
      predicate: (q) => !!q.state.data && sources.some((s) => isAtOrBelow(q.state.data as AppNode, s.id)),
    });
  }
  const folders = new Set([targetId, ...(moved ? sources.flatMap((s) => (s.parentId ? [s.parentId] : [])) : [])]);
  await Promise.all([...folders].map((id) => qc.invalidateQueries({ queryKey: queryKeys.childLists(id) })));
}
