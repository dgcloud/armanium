import type { DocEditorConfig, OnlineEditSettings } from '../onlineEdit/rules';
import { getStoredTicket } from './client';

// The OnlyOffice plugin's webscripts (https://github.com/ONLYOFFICE/onlyoffice-alfresco), same origin like the
// REST API. Checked on plugin 8.4.0, see README "Online editing".
const PLUGIN = '/alfresco/s/parashift/onlyoffice';

/** A failed call throws an Error with the HTTP `status` and the response text as message, as js-api does. */
async function pluginGet<T>(path: string): Promise<T> {
  // Like the CMIS calls (api/checkout.ts): the session ticket authenticates in the header, never in the URL.
  const res = await fetch(`${PLUGIN}/${path}`, { headers: { Authorization: `Basic ${btoa(getStoredTicket() ?? '')}` } });
  const text = await res.text();
  if (!res.ok) throw Object.assign(new Error(text), { status: res.status });
  return JSON.parse(text) as T;
}

/** The formats the plugin supports. 404 when the plugin is not installed. */
export const getOnlineEditSettings = () => pluginGet<OnlineEditSettings>('onlyoffice-settings');

export interface PrepareResult {
  /** The document server's script (api.js). */
  documentServerApiUrl: string;
  /** For `new DocsAPI.DocEditor`, signed by the plugin. `document.title` is the file name. */
  editorConfig: DocEditorConfig & { document?: { title?: string } };
}

/**
 * Asks the plugin for the editor's configuration of a document. For a free document the user may update this
 * also locks it (see README "Online editing"). 404: no such node; 403: no read access; 500 with "File type is
 * not supported".
 */
export const prepareEditor = (nodeId: string) =>
  pluginGet<PrepareResult>(`prepare?nodeRef=${encodeURIComponent(`workspace://SpacesStore/${nodeId}`)}`);

export type PrepareFailure = 'notFound' | 'noAccess' | 'unsupported' | 'failed';

/** What a failed `prepareEditor` tells the user. */
export function prepareFailure(error: unknown): PrepareFailure {
  const { status, message } = (error ?? {}) as { status?: number; message?: string };
  if (status === 404) return 'notFound';
  if (status === 403) return 'noAccess';
  if (status === 500 && /File type is not supported/.test(message ?? '')) return 'unsupported';
  return 'failed';
}
