import { apis, isNotFoundOrForbidden } from './client';

/** The repository's Shared folder and the signed-in user's home folder, shown beside the sites. */
export type RootKind = 'shared' | 'my';

/** A resolved root: `label` is its name in the UI language (the folder's own name is repository data). */
export interface BrowseRoot {
  kind: RootKind;
  id: string;
  label: string;
  /** The user may add items there (the repository's `create`): then Copy to and Move to have a destination. */
  canCreate: boolean;
}

const ALIAS = { shared: '-shared-', my: '-my-' } as const;

// Module state because `can` and the action rules have no hook to ask; set before any page shows a root (see useBrowseLocation).
const resolved: Partial<Record<RootKind, string>> = {};

// Roots whose request failed (not 403, 404): what they are is unknown, so nothing outside the sites may be taken for an ordinary folder.
const failed = new Set<RootKind>();

/** A root is told from other folders by its node id: the names are repository data (renameable, per installation). */
export const isRootFolder = (node: { id?: string }): boolean => !!node.id && Object.values(resolved).includes(node.id);

/** Whether a root could not be resolved for want of an answer: its folder is then not known by id (see `isBrowseRoot`). */
export const anyRootFailed = (): boolean => failed.size > 0;

/** Whether the node is a resolved root or inside one. */
export const isInResolvedRoot = (chain: { id?: string }[]): boolean => chain.some(isRootFolder);

/**
 * The node id behind the alias; remembered for `isRootFolder`. Null when the user cannot read it (403, 404: a final answer,
 * nothing to retry); any other failure throws, so that it is not taken for "there is no such root".
 */
export async function resolveRoot(kind: RootKind): Promise<{ id: string; canCreate: boolean } | null> {
  try {
    const { entry } = await apis.nodes.getNode(ALIAS[kind], { include: ['allowableOperations'], fields: ['id', 'allowableOperations'] });
    resolved[kind] = entry.id;
    failed.delete(kind);
    return { id: entry.id, canCreate: !!entry.allowableOperations?.includes('create') };
  } catch (error) {
    delete resolved[kind];
    if (isNotFoundOrForbidden(error)) {
      failed.delete(kind);
      return null;
    }
    failed.add(kind);
    throw error;
  }
}
