import {
  apis,
  clearSession,
  getApi,
  getStoredTicket,
  getStoredUsername,
  resetApi,
  storeSession,
} from './client';

export interface SessionUser {
  id: string;
  displayName: string;
  email: string;
}

export async function login(username: string, password: string): Promise<void> {
  resetApi();
  await getApi().login(username, password);
  const ticket = getApi().getTicketEcm();
  if (!ticket) {
    throw new Error('No ticket after login');
  }
  storeSession(ticket, username);
}

/** Validates the stored ticket at app start. Returns the username or null. */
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
  } catch {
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
  };
}
