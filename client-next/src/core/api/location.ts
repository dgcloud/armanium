import type { PathElement } from './nodes';
import { anyRootFailed, isInResolvedRoot, isRootFolder, type BrowseRoot, type RootKind } from './roots';

export interface NodeLocation {
  /** Site id when the node is inside `/Sites/<id>/documentLibrary`, else null. */
  siteId: string | null;
  /** Shared Files or My Files when the node is that folder or inside it (then `siteId` is null); else not set. */
  root?: RootKind;
  /**
   * Trail ending with the node itself. Inside a site it starts at the documentLibrary, labelled
   * with the site title, and is empty while no title is given (the site's short id is no name for
   * people); inside Shared Files or My Files it starts at that folder, labelled as `roots` says;
   * elsewhere it is the whole path from the repository root.
   */
  crumbs: PathElement[];
}

/** Index of a site's `documentLibrary` in the chain from the repository root, -1 when it is not inside a site. */
const siteLibraryAt = (chain: { name: string }[]): number =>
  chain.findIndex((el, i) => i >= 2 && el.name === 'documentLibrary' && chain[i - 2].name === 'Sites');

/** Pure: works on the node's ancestors (`pathElements`, node excluded) plus the node itself; `roots` are the resolved ones. */
export function locateNode(
  node: { id: string; name: string; pathElements: PathElement[] },
  siteTitle?: string,
  roots: BrowseRoot[] = [],
): NodeLocation {
  const chain = [...node.pathElements, { id: node.id, name: node.name }];
  const at = chain.findIndex((el) => roots.some((r) => r.id === el.id));
  if (at >= 0) {
    const root = roots.find((r) => r.id === chain[at].id)!;
    return { siteId: null, root: root.kind, crumbs: [{ id: root.id, name: root.label }, ...chain.slice(at + 1)] };
  }
  const lib = siteLibraryAt(chain);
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

/**
 * The root of a tree of folders: a site's library or Shared Files or My Files. The repository would allow more
 * on them (delete, rename) than the client offers, so actions on the root and anything that makes no sense for one
 * (zip, copy, favourite, comments, the properties form) ask this. Use `isSiteLibrary` for what is about the site.
 * While a root's request has failed its id is unknown: any folder outside the sites and the resolved root might be it
 * (the user's home or Shared), so it counts as one (fails closed; nothing is offered that changes it). A document never
 * is one, so it keeps what the repository allows.
 */
export const isBrowseRoot = (node: { id?: string; name: string; isFolder: boolean; pathElements: PathElement[] }): boolean => {
  if (isSiteLibrary(node) || isRootFolder(node)) return true;
  if (!node.isFolder || !anyRootFailed()) return false;
  const chain = [...node.pathElements, { id: node.id, name: node.name }];
  return siteLibraryAt(chain) < 0 && !isInResolvedRoot(chain);
};
