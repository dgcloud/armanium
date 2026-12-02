import { custom } from '../custom';
import { contentUrl } from './api/content';
import type { AppNode } from './api/nodes';
import type { Messages } from './i18n/en';
import type { Translate } from './i18n';

/**
 * A quick action for a document in the right panel. Give it either `href` or `run`.
 * `href` is an app route (starts with `/`, rendered as a router link) or an absolute URL.
 */
export type DocumentAction = {
  id: string;
  /** A message key, or a function for text that is not a core message. */
  label: keyof Messages | ((t: Translate, node: AppNode) => string);
  isAvailable: (node: AppNode) => boolean;
} & ({ href: (node: AppNode) => string } | { run: (node: AppNode) => void });

const isFile = (node: AppNode) => node.isFile;

export const coreDocumentActions: DocumentAction[] = [
  { id: 'view', label: 'actionView', isAvailable: isFile, href: (n) => `/document/${n.id}` },
  { id: 'download', label: 'actionDownload', isAvailable: isFile, href: (n) => contentUrl(n.id, true) },
];

/** Core actions first, then the customer's. */
export const getDocumentActions = (node: AppNode): DocumentAction[] =>
  [...coreDocumentActions, ...(custom.documentActions ?? [])].filter((a) => a.isAvailable(node));
