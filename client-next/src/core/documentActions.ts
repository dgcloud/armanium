import type { ComponentType } from 'react';
import { custom } from '../custom';
import { DeleteDialog, NewFolderDialog, RenameDialog, type ActionDialogProps } from './actions/dialogs';
import { CopyDialog, MoveDialog } from './actions/DestinationDialog';
import { DownloadDialog } from './actions/DownloadDialog';
import { can, type Operation } from './actions/permissions';
import { isSiteLibrary } from './api/location';
import { NewVersionDialog } from './versions/NewVersionDialog';
import { contentUrl } from './api/content';
import type { AppNode } from './api/nodes';
import type { Messages } from './i18n/en';
import type { Translate } from './i18n';

export type { ActionDialogProps };

/**
 * Where an action is offered. `create`: the toolbar's Create menu, for the folder shown (so it
 * usually requires `create`); `row`: the ⋯ menu of a document row or folder card; `panel`: the
 * quick actions in the details panel; `versions`: above the version history in the Versions tab;
 * `selection`: the selection bar, for all checked items at once (its dialog gets them as `nodes`).
 */
export type ActionPlacement = 'create' | 'row' | 'panel' | 'versions' | 'selection';

/**
 * An action on a document or folder. Give it `href`, `run` or `dialog`.
 * `href` is an app route (starts with `/`) or an absolute URL; `dialog` is a component shown in a
 * modal, which calls `onClose` when done.
 */
export type DocumentAction = {
  id: string;
  /** A message key, or a function for text that is not a core message. */
  label: keyof Messages | ((t: Translate, node: AppNode) => string);
  /** Default `['panel']`. */
  placements?: ActionPlacement[];
  /** The repository permission it needs on the node, checked by `can` (locks included). */
  requires?: Operation;
  /** Only for users who may add items somewhere (a site role above consumer): copy and move need a destination. */
  needsDestination?: boolean;
  isAvailable: (node: AppNode) => boolean;
} & ({ href: (node: AppNode) => string } | { run: (node: AppNode) => void } | { dialog: ComponentType<ActionDialogProps> });

const isFile = (node: AppNode) => node.isFile;
const always = () => true;

export const coreDocumentActions: DocumentAction[] = [
  { id: 'newFolder', label: 'actionNewFolder', placements: ['create'], requires: 'create', isAvailable: always, dialog: NewFolderDialog },
  { id: 'view', label: 'actionView', placements: ['row', 'panel'], isAvailable: isFile, href: (n) => `/document/${n.id}` },
  { id: 'download', label: 'actionDownload', placements: ['row', 'panel'], isAvailable: isFile, href: (n) => contentUrl(n.id, true) },
  { id: 'downloadZip', label: 'actionDownloadZip', placements: ['row', 'panel'], isAvailable: (n) => n.isFolder && !isSiteLibrary(n), dialog: DownloadDialog },
  // One checked document downloads directly, anything else as a zip.
  { id: 'downloadSelection', label: 'actionDownload', placements: ['selection'], isAvailable: always, dialog: DownloadDialog },
  { id: 'rename', label: 'actionRename', placements: ['row', 'panel'], requires: 'update', isAvailable: always, dialog: RenameDialog },
  { id: 'newVersion', label: 'actionNewVersion', placements: ['row', 'panel', 'versions'], requires: 'update', isAvailable: isFile, dialog: NewVersionDialog },
  { id: 'copy', label: 'actionCopy', placements: ['row', 'panel', 'selection'], needsDestination: true, isAvailable: (n) => !isSiteLibrary(n), dialog: CopyDialog },
  { id: 'move', label: 'actionMove', placements: ['row', 'panel', 'selection'], requires: 'delete', needsDestination: true, isAvailable: always, dialog: MoveDialog },
  { id: 'delete', label: 'actionDelete', placements: ['row', 'panel', 'selection'], requires: 'delete', isAvailable: always, dialog: DeleteDialog },
];

/** What decides an action besides the node: who the user is and whether they may add items anywhere. */
export interface ActionUser {
  id: string | null;
  /** The user has a site role above consumer, so copy and move have somewhere to go. */
  mayFile?: boolean;
}

const allActions = () => [...coreDocumentActions, ...(custom.documentActions ?? [])];

const allowed = (a: DocumentAction, node: AppNode, user: ActionUser) =>
  (!a.requires || can(node, a.requires, user.id)) && (!a.needsDestination || !!user.mayFile) && a.isAvailable(node);

const offeredAt = (a: DocumentAction, placement: ActionPlacement) => (a.placements ?? ['panel']).includes(placement);

/** The actions offered for `node` at `placement` to the user: core ones first, then the customer's. */
export const getDocumentActions = (node: AppNode, placement: ActionPlacement = 'panel', user: string | null | ActionUser = null): DocumentAction[] => {
  const u = typeof user === 'object' && user !== null ? user : { id: user };
  return allActions().filter((a) => offeredAt(a, placement) && allowed(a, node, u));
};

export interface SelectionActions {
  /** Allowed for every checked item, in registry order. */
  offered: DocumentAction[];
  /** Selection-bar actions left out, with how many of the checked items prevent each. */
  unavailable: { action: DocumentAction; blocked: number }[];
}

/** The selection bar's actions for the checked `nodes`: an action is offered only when every one of them allows it. */
export function getSelectionActions(nodes: AppNode[], user: ActionUser, actions: DocumentAction[] = allActions()): SelectionActions {
  const result: SelectionActions = { offered: [], unavailable: [] };
  if (nodes.length === 0) return result;
  for (const a of actions.filter((x) => offeredAt(x, 'selection'))) {
    const blocked = nodes.filter((n) => !allowed(a, n, user)).length;
    if (blocked === 0) result.offered.push(a);
    // Nobody could ever do it (no destination at all): nothing to explain per item.
    else if (!(a.needsDestination && !user.mayFile)) result.unavailable.push({ action: a, blocked });
  }
  return result;
}

export const actionLabel = (a: DocumentAction, t: Translate, node: AppNode) => (typeof a.label === 'function' ? a.label(t, node) : t(a.label));
