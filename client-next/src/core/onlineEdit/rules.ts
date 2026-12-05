// Pure online-editing decisions: no browser or API imports, so Vitest runs them in Node.
import type { AppNode } from '../api/nodes';
import { checkoutState, type CheckoutNode } from '../checkout/checkoutRules';

/** What the client reads of the plugin's `onlyoffice-settings` answer. */
export interface OnlineEditSettings {
  /** Formats that are edited with loss (txt, csv, rtf, ...), switched on or off in the plugin's settings. */
  editableFormats?: Record<string, boolean>;
  supportedFormats?: { name: string; type?: string; actions: string[]; convert?: string[] }[];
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

/** What a document is converted to: the plugin's own rule by the format's `type` (WORD, CELL, SLIDE). */
export type ConvertTarget = 'docx' | 'xlsx' | 'pptx';

const TARGET_OF_TYPE: Record<string, ConvertTarget> = { WORD: 'docx', CELL: 'xlsx', SLIDE: 'pptx' };

export const CONVERT_MIME: Record<ConvertTarget, string> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

/**
 * Extension (lower case) -> what the format is converted to: formats of type WORD, CELL or SLIDE whose `convert`
 * list names the target of its type, as the plugin's convert action and its own client decide. The target
 * formats themselves are left out (nothing to convert).
 */
export function convertTargets(settings: OnlineEditSettings): ReadonlyMap<string, ConvertTarget> {
  const targets = new Map<string, ConvertTarget>();
  for (const f of settings.supportedFormats ?? []) {
    const target = TARGET_OF_TYPE[f.type ?? ''];
    const extension = f.name.toLowerCase();
    if (target && extension !== target && f.convert?.includes(target)) targets.set(extension, target);
  }
  return targets;
}

/** "a.b.ODT" -> "a.b.docx"; null for a name without extension (or only one): it is not converted. */
export function convertedName(name: string, target: ConvertTarget): string | null {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? `${name.slice(0, dot)}.${target}` : null;
}

/** The two ways to store a conversion, with what the user may do; `target` is the format it gets. */
export interface ConvertWays {
  target: ConvertTarget;
  /** A new version of the document: needs `update` on it. */
  version: boolean;
  /** A new document next to it: needs `create` in the folder. */
  document: boolean;
}

/**
 * What a file is converted to when Convert format may be offered for it at all: a file the plugin converts that is free
 * (not locked in any way: a plain lock, the editor's lock and a check-out all keep it away, as does being a working copy).
 */
export function convertTarget(node: CheckoutNode, targets: ReadonlyMap<string, ConvertTarget> | null | undefined): ConvertTarget | null {
  const target = targets?.get(extensionOf(node.name));
  return target && node.isFile && checkoutState(node) === 'none' && convertedName(node.name, target) ? target : null;
}

/**
 * Convert format: `convertTarget`, and the user may store a result of it in at least one way. `parentCanCreate` is
 * undefined while the folder's permissions are not known (not read yet, or not readable): unknown is not allowed, so
 * the new document is not offered then.
 */
export function convertWays(
  node: CheckoutNode & Pick<AppNode, 'parentId'>,
  targets: ReadonlyMap<string, ConvertTarget> | null | undefined,
  parentCanCreate?: boolean,
): ConvertWays | null {
  const target = convertTarget(node, targets);
  if (!target) return null;
  const ways = { target, version: node.allowableOperations.includes('update'), document: !!node.parentId && parentCanCreate === true };
  return ways.version || ways.document ? ways : null;
}

/**
 * Extension (lower case) -> the formats the plugin's Download as writes it to: the format's `convert` list as the plugin
 * has it (its entries are not all formats of their own: pdfa, bmp, ...). A format with none is left out.
 */
export function downloadAsTargets(settings: OnlineEditSettings): ReadonlyMap<string, readonly string[]> {
  const targets = new Map<string, readonly string[]>();
  for (const f of settings.supportedFormats ?? []) if (f.convert?.length) targets.set(f.name.toLowerCase(), f.convert);
  return targets;
}

/** The formats Download as offers for a file (it needs read access only and stores nothing), undefined for none. */
export const downloadAsFormats = (node: Pick<AppNode, 'isFile' | 'name'>, targets: ReadonlyMap<string, readonly string[]> | null | undefined) =>
  node.isFile ? targets?.get(extensionOf(node.name)) : undefined;

/** The plugin hands an image format one image per page, as a zip file. */
export const IMAGE_FORMATS: readonly string[] = ['bmp', 'gif', 'jpg', 'png'];

export const downloadAsLabel = (format: string): string => (format === 'pdfa' ? 'PDF/A' : format.toUpperCase());

/** What Create offers besides a folder: the type in the address, and the mimetype the plugin creates it from. */
export const CREATE_MIME = {
  docx: CONVERT_MIME.docx,
  xlsx: CONVERT_MIME.xlsx,
  pptx: CONVERT_MIME.pptx,
  pdf: 'application/pdf',
} as const;
export type CreateType = keyof typeof CREATE_MIME;
export const isCreateType = (type: string | null): type is CreateType => !!type && Object.keys(CREATE_MIME).includes(type);

/** The app route that creates a blank document of `type` in a folder and opens the editor on it. */
export const newDocumentPath = (folderId: string, type: CreateType) => `/edit/new?parent=${encodeURIComponent(folderId)}&type=${type}`;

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
