import {
  apis,
  clearSession,
  getApi,
  getStoredTicket,
  getStoredUsername,
  httpStatus,
  resetApi,
  storeSession,
} from './client';

export interface SessionUser {
  id: string;
  displayName: string;
  email: string;
  /** A repository administrator (`capabilities.isAdmin`): may unlock and cancel others' check-outs. */
  isAdmin: boolean;
}

export async function login(username: string, password: string): Promise<void> {
  resetApi();
  // AlfrescoApi.login() leaves an unhandled rejection when it fails (js-api attaches a .then
  // without a catch), so fetch the ticket directly and build the api around it.
  const { entry } = await apis.auth.createTicket({ userId: username, password });
  if (!entry.id) {
    throw new Error('No ticket after login');
  }
  storeSession(entry.id, username);
  resetApi(entry.id);
}

/**
 * Validates the stored ticket at app start. Returns the username, or null when there is no session
 * or the server rejected the ticket (401; the session is then discarded). Any other failure
 * (network error, aborted request, 5xx) throws and keeps the session, since the ticket may be fine.
 */
export async function restoreSession(): Promise<string | null> {
  const ticket = getStoredTicket();
  const username = getStoredUsername();
  if (!ticket || !username) {
    return null;
  }
  resetApi(ticket);
  try {
    await apis.auth.validateTicket();
    return username;
  } catch (error) {
    if (httpStatus(error) !== 401) throw error;
    clearSession();
    resetApi();
    return null;
  }
}

export async function logout(): Promise<void> {
  try {
    await getApi().logout();
  } catch {
    // The ticket may already be invalid; irrelevant when logging out.
  }
  clearSession();
  resetApi();
}

export async function getCurrentUser(): Promise<SessionUser> {
  const person = await apis.people.getPerson('-me-');
  return {
    id: person.entry.id,
    displayName: person.entry.displayName ?? person.entry.id,
    email: person.entry.email ?? '',
    isAdmin: person.entry.capabilities?.isAdmin ?? false,
  };
}
