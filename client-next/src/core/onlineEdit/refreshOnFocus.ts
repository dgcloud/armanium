import type { QueryClient } from '@tanstack/react-query';
import type { AppNode } from '../api/nodes';
import { queryKeys } from '../hooks/queries';

const WATCH_MS = 10 * 60_000;
const watching = new Map<string, () => void>();

/**
 * A document opened in a new tab (Edit online) changes there, and refetching on window focus is off: for the
 * next ten minutes every focus of this window reads the node, the lists of its folder and the search results
 * again. The plugin releases its lock about ten seconds after the editor closed, so the first focus after
 * closing can still show the lock; the next focus shows it gone. For a folder (Create > Document) its own
 * lists are read again, where the new document appears.
 */
export function refreshOnFocus(qc: QueryClient, node: Pick<AppNode, 'id' | 'parentId' | 'isFolder'>) {
  watching.get(node.id)?.();
  const until = Date.now() + WATCH_MS;
  const stop = () => {
    window.removeEventListener('focus', onFocus);
    watching.delete(node.id);
  };
  const onFocus = () => {
    if (Date.now() > until) return stop();
    void qc.invalidateQueries({ queryKey: queryKeys.node(node.id) });
    const listed = node.isFolder ? node.id : node.parentId;
    if (listed) void qc.invalidateQueries({ queryKey: queryKeys.childLists(listed) });
    void qc.invalidateQueries({ queryKey: queryKeys.allSearchResults() });
  };
  window.addEventListener('focus', onFocus);
  watching.set(node.id, stop);
}
