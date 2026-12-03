import type { PathElement } from './nodes';

export interface NodeLocation {
  /** Site id when the node is inside `/Sites/<id>/documentLibrary`, else null. */
  siteId: string | null;
  /**
   * Trail ending with the node itself. Inside a site it starts at the documentLibrary, labelled
   * with the site title, and is empty while no title is given (the site's short id is no name for
   * people); elsewhere it is the whole path from the repository root.
   */
  crumbs: PathElement[];
}

/** Pure: works on the node's ancestors (`pathElements`, node excluded) plus the node itself. */
export function locateNode(
  node: { id: string; name: string; pathElements: PathElement[] },
  siteTitle?: string,
): NodeLocation {
  const chain = [...node.pathElements, { id: node.id, name: node.name }];
  const lib = chain.findIndex((el, i) => i >= 2 && el.name === 'documentLibrary' && chain[i - 2].name === 'Sites');
  if (lib < 0) return { siteId: null, crumbs: chain };
  const siteId = chain[lib - 1].name;
  if (siteTitle === undefined) return { siteId, crumbs: [] };
  const crumbs = chain.slice(lib);
  crumbs[0] = { id: crumbs[0].id, name: siteTitle };
  return { siteId, crumbs };
}

/** A site's documentLibrary itself: the root of the site's folders, never renamed or deleted from here. */
export const isSiteLibrary = (node: { name: string; pathElements: PathElement[] }): boolean =>
  node.name === 'documentLibrary' && node.pathElements[node.pathElements.length - 2]?.name === 'Sites';
