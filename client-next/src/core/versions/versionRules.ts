// Pure version decisions: no browser or API imports, so Vitest runs them in Node.

/**
 * The labels the next minor and major version get. A document without a label was never versioned;
 * it is made versionable first (its content becomes 1.0), so it goes on from 1.0 too.
 */
export function nextVersionLabels(current: string | null): { minor: string; major: string } {
  const [major, minor] = (current ?? '1.0').split('.').map(Number);
  if (!Number.isInteger(major) || !Number.isInteger(minor)) return { minor: '', major: '' };
  return { minor: `${major}.${minor + 1}`, major: `${major + 1}.0` };
}

const extension = (name: string) => {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(dot + 1).toLowerCase() : '';
};

/**
 * Whether a file sent as a new version is of another type than the document. The repository keeps
 * the document's name and the mimetype its extension implies, so such content would be mislabelled.
 */
export const isOtherType = (documentName: string, fileName: string): boolean => extension(documentName) !== extension(fileName);

/**
 * Which version is the document's current one. The history is newest first and its first entry is what the
 * repository holds as current (deleting it would revert the document); a cached node can be older than the
 * list just read (or the other way round while both reload), so the node's label guards too.
 * `current` is marked; a `guarded` version gets neither Revert nor Delete.
 */
export function currentVersion(label: string, newest: string | undefined, nodeLabel: string | null): { current: boolean; guarded: boolean } {
  const current = label === (newest ?? nodeLabel);
  return { current, guarded: current || label === nodeLabel };
}

/**
 * The versions once each, the first occurrence kept. The history is paged by offset on a newest-first list, so a
 * version added between two pages pushes the last entry of one onto the next.
 */
export function uniqueByLabel<T extends { label: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  return items.filter((i) => !seen.has(i.label) && !!seen.add(i.label));
}
