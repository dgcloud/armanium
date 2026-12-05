// Pure online-editing decisions: no browser or API imports, so Vitest runs them in Node.
import { checkoutState, type CheckoutNode } from '../checkout/checkoutRules';

/** What the client reads of the plugin's `onlyoffice-settings` answer. */
export interface OnlineEditSettings {
  /** Formats that are edited with loss (txt, csv, rtf, ...), switched on or off in the plugin's settings. */
  editableFormats?: Record<string, boolean>;
  supportedFormats?: { name: string; actions: string[] }[];
}

/**
 * The file extensions the plugin edits: a format with the `edit` action, or with `lossy-edit` when the plugin's
 * settings switch it on. The same as the plugin's own client (`onlyoffice-alfresco-extension`, its rules file)
 * and the server's `isEditable`: the plugin lists in `editableFormats` only the lossy ones.
 */
export function editableExtensions(settings: OnlineEditSettings): Set<string> {
  const editable = (f: { name: string; actions: string[] }) =>
    f.actions.includes('edit') || (f.actions.includes('lossy-edit') && settings.editableFormats?.[f.name] === true);
  return new Set((settings.supportedFormats ?? []).filter(editable).map((f) => f.name.toLowerCase()));
}

/** The extension of a file name in lower case, '' when it has none. */
export const extensionOf = (name: string): string => (name.includes('.') ? name.slice(name.lastIndexOf('.') + 1).toLowerCase() : '');

/**
 * Edit online: a file of an editable format that the user may update and that is free or already open in the
 * online editor (co-editing). `can` is not used: it counts the editor's lock as a lock. A plain lock, a check-out
 * and a working copy keep it away. `formats` is null while unknown, when online editing is off or the plugin missing.
 */
export const mayEditOnline = (node: CheckoutNode, formats: ReadonlySet<string> | null | undefined): boolean =>
  !!formats && node.isFile && node.allowableOperations.includes('update') && formats.has(extensionOf(node.name))
  && ['none', 'editingOnline'].includes(checkoutState(node));

/** The editor's configuration as the plugin's `prepare` sends it: only what this client touches is typed. */
export interface DocEditorConfig {
  type?: string;
  events?: Record<string, () => void>;
  editorConfig?: { lang?: string; createUrl?: string; templates?: unknown; customization?: Record<string, unknown> };
  [key: string]: unknown;
}

export interface EditorChoices {
  lang: string;
  mobile: boolean;
  closeText: string;
  onClose: () => void;
}

/**
 * The configuration for `new DocsAPI.DocEditor`: the plugin's, with the changes its own client makes (the UI
 * language, the mobile editor) and without what points to Alfresco Share (go back, create new, templates);
 * the Close button closes this tab. The answer is not changed (it is cached).
 */
export function editorConfigFor(config: DocEditorConfig, { lang, mobile, closeText, onClose }: EditorChoices): DocEditorConfig {
  const { createUrl, templates, customization, ...inner } = config.editorConfig ?? {};
  const { goback, ...kept } = customization ?? {};
  return {
    ...config,
    ...(mobile && { type: 'mobile' }),
    editorConfig: { ...inner, lang, customization: { ...kept, close: { visible: true, text: closeText } } },
    events: { ...config.events, onRequestClose: onClose },
  };
}
