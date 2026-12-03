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
