const PREFIX = 'armanium.';

// localStorage can throw (private mode, blocked site data); persistence is best effort.
export function readStored(key: string): string | null {
  try {
    return localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}

export function writeStored(key: string, value: string): void {
  try {
    localStorage.setItem(PREFIX + key, value);
  } catch {
    // ignore
  }
}

export function removeStored(key: string): void {
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    // ignore
  }
}

// The site the user last browsed, remembered per username so `/` can return there.
export const getLastSite = (username: string): string | null => readStored(`lastSite.${username}`);
export const setLastSite = (username: string, siteId: string): void =>
  writeStored(`lastSite.${username}`, siteId);
