import { locateNode } from '../api/location';
import type { AppNode } from '../api/nodes';
import { useNode, useSite } from './queries';

/** Site and breadcrumb trail of a node (null/empty while it or its site loads, see `siteLoading`). */
export function useNodeLocation(node: AppNode | undefined) {
  const siteId = node ? locateNode(node).siteId : null;
  const site = useSite(siteId);
  // A site that cannot be read leaves its id as the only name there is.
  const title = site.data?.title ?? (site.isError ? siteId! : undefined);
  return {
    siteId,
    site: site.data ?? null,
    siteLoading: !!siteId && site.isPending,
    crumbs: node ? locateNode(node, title).crumbs : [],
  };
}

/** Node, site and breadcrumb trail for a node id; `isPending` until the node and its site title are known. */
export function useBrowseLocation(nodeId: string | undefined) {
  const node = useNode(nodeId);
  const location = useNodeLocation(node.data);
  return {
    node: node.data,
    isPending: (!!nodeId && node.isPending) || location.siteLoading,
    error: node.error,
    ...location,
  };
}
