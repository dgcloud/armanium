import { locateNode } from '../api/location';
import type { AppNode } from '../api/nodes';
import { useBrowseRoots, useNode, useSite } from './queries';

/** Site, root (Shared Files or My Files) and breadcrumb trail of a node (null/empty while it or its site loads, see `siteLoading`). */
export function useNodeLocation(node: AppNode | undefined) {
  const { roots, isPending: rootsLoading } = useBrowseRoots();
  const { siteId, root } = node ? locateNode(node, undefined, roots) : { siteId: null, root: undefined };
  const site = useSite(siteId);
  // A site that cannot be read leaves its id as the only name there is.
  const title = site.data?.title ?? (site.isError ? siteId! : undefined);
  return {
    siteId,
    root,
    site: site.data ?? null,
    siteLoading: !!siteId && site.isPending,
    // Only a node outside the sites can be in a root (and then must not show the repository's folder names), so only it waits.
    rootsLoading: rootsLoading && !siteId,
    crumbs: node ? locateNode(node, title, roots).crumbs : [],
  };
}

/**
 * Node, site and breadcrumb trail for a node id; `isPending` until the node, its site title and the roots are known
 * (the roots tell what the node is, and what may be done to it, see `isRootFolder`).
 */
export function useBrowseLocation(nodeId: string | undefined) {
  const node = useNode(nodeId);
  const location = useNodeLocation(node.data);
  return {
    node: node.data,
    isPending: (!!nodeId && node.isPending) || location.siteLoading || location.rootsLoading,
    error: node.error,
    ...location,
  };
}
