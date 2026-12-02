import { AlfrescoApi, AuthenticationApi, PeopleApi } from '@alfresco/js-api';
import { readStored, removeStored, writeStored } from '../storage';

let api: AlfrescoApi | null = null;
let acceptLanguage = 'en';
let unauthorizedHandler: (() => void) | null = null;

function createApi(ticketEcm?: string): AlfrescoApi {
  const instance = new AlfrescoApi({
    hostEcm: window.location.origin,
    contextRoot: 'alfresco',
    provider: 'ECM',
    authType: 'BASIC',
    ...(ticketEcm ? { ticketEcm } : {}),
  });
  // Localised metadata (e.g. mltext properties) is resolved per request locale.
  const clients = [
    instance.contentClient,
    instance.contentPrivateClient,
    instance.authClient,
    instance.searchClient,
    instance.discoveryClient,
    instance.gsClient,
    instance.processClient,
  ] as (
    | { defaultHeaders?: Record<string, string>; on(event: 'unauthorized', fn: () => void): unknown }
    | undefined
  )[];
  for (const client of clients) {
    if (client) {
      client.defaultHeaders = { ...client.defaultHeaders, 'Accept-Language': acceptLanguage };
      // js-api emits 'unauthorized' on each sub-client, not on the AlfrescoApi object.
      client.on('unauthorized', () => {
        clearSession();
        unauthorizedHandler?.();
      });
    }
  }
  return instance;
}

export function getApi(): AlfrescoApi {
  if (!api) {
    api = createApi(getStoredTicket() ?? undefined);
  }
  return api;
}

/** Follows the UI language; recreates the api instance because headers are fixed at creation. */
export function setApiLanguage(language: string) {
  acceptLanguage = language;
  if (api) {
    api = createApi(getStoredTicket() ?? undefined);
  }
}

/** Register global handling of 401 (e.g. back to the login page). */
export function onUnauthorized(handler: () => void) {
  unauthorizedHandler = handler;
}

export function getStoredTicket(): string | null {
  return readStored('ticket');
}

export function getStoredUsername(): string | null {
  return readStored('user');
}

export function storeSession(ticket: string, username: string) {
  writeStored('ticket', ticket);
  writeStored('user', username);
}

export function clearSession() {
  removeStored('ticket');
  removeStored('user');
}

/** Replace the api instance (after login/logout) so every API class gets the right ticket. */
export function resetApi(ticketEcm?: string) {
  api = createApi(ticketEcm);
}

export const apis = {
  get auth() {
    return new AuthenticationApi(getApi());
  },
  get people() {
    return new PeopleApi(getApi());
  },
};
