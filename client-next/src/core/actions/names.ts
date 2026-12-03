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
