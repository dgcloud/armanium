// The repository's cm:name constraint, checked on ACS 26.1: these characters anywhere, or a dot or
// space at the end, are refused with 422. Leading spaces, other punctuation, any Unicode and
// names of 2000 characters are accepted; duplicates in a folder (any letter case) are refused with 409.
const FORBIDDEN = /["*\\<>?/:|]/;

export type NameProblem = 'required' | 'characters' | 'ending';

/** What is wrong with a new name, or null; duplicates are left to the server. */
export function nameProblem(name: string): NameProblem | null {
  if (name.trim() === '') return 'required';
  if (FORBIDDEN.test(name)) return 'characters';
  if (/[. ]$/.test(name)) return 'ending';
  return null;
}

/** The end of the file name stem: before the last dot of a file, the whole name otherwise. */
export function stemEnd(name: string, isFile: boolean): number {
  const dot = name.lastIndexOf('.');
  return isFile && dot > 0 ? dot : name.length;
}
