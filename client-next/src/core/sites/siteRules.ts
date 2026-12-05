import { errorSummary, httpStatus } from '../api/client';

/** The repository's limit for a site id (ACS 26.1: "Site id exceeds max length of 72 characters"). */
export const SHORT_NAME_MAX = 72;

/** A short name from a title: lower case, å and ä as a, ö as o, any other run of non-alphanumerics as one dash. */
export const suggestShortName = (title: string): string =>
  title
    .toLowerCase()
    .replace(/[åä]/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+/, '')
    .slice(0, SHORT_NAME_MAX)
    .replace(/-+$/, '');

export type ShortNameProblem = 'required' | 'characters' | 'long';

/** What the repository would refuse in a short name (ACS 26.1: letters, digits and dashes; capitals are accepted). */
export function shortNameProblem(value: string): ShortNameProblem | null {
  if (!value) return 'required';
  if (!/^[A-Za-z0-9-]+$/.test(value)) return 'characters';
  return value.length > SHORT_NAME_MAX ? 'long' : null;
}

export type CreateSiteError = 'taken' | 'refusedName' | 'lost' | 'failed';

/**
 * Why `POST /sites` failed. Checked on ACS 26.1: 409 is a short name in use; 400 that names the id is one with other
 * characters or over 72 (both are checked before sending, so this is a rule the client does not know), any other 400
 * (a title, a visibility) is not about the name; no answer, or one from a proxy or a failing server, may mean the site was made.
 */
export function createSiteError(error: unknown): CreateSiteError {
  const status = httpStatus(error);
  if (status === 409) return 'taken';
  if (status === 400 && /site id/i.test(errorSummary(error))) return 'refusedName';
  return status === undefined || status >= 500 ? 'lost' : 'failed';
}

export type MemberError = 'duplicate' | 'lastManager' | 'forbidden' | 'notFound' | 'gone' | 'network' | 'unclear' | 'failed';

/**
 * Why a membership change was refused (ACS 26.1, see the README): 409 is already a member; 422 is either "a site
 * requires at least one site manager" or a missing right to change members; 400 on a removal is the last manager, and
 * on a change or a group's removal that the authority is no member; 403 is a missing right; 404 an unknown user or group,
 * or a caller who is no member of a private site. The texts are the precise path; a 422 or a removal's 400 that no text
 * explains is `unclear` (the repository's language is not ours), and `memberOutcome` decides it.
 */
export function memberError(error: unknown, verb: 'add' | 'change' | 'remove'): MemberError {
  const status = httpStatus(error);
  const summary = errorSummary(error);
  if (status === 409) return 'duplicate';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'notFound';
  if (status === 422) {
    if (/site manager/i.test(summary)) return 'lastManager';
    return /permission/i.test(summary) ? 'forbidden' : 'unclear';
  }
  if (status === 400) {
    if (verb === 'remove' && /last manager/i.test(summary)) return 'lastManager';
    if (/not a member/i.test(summary)) return 'gone';
    return verb === 'remove' ? 'unclear' : 'failed';
  }
  // No answer, or one from a proxy or a failing server: the change may have been made.
  return status === undefined || status >= 500 ? 'network' : 'failed';
}

export type MemberOutcome = MemberError | 'lostRights';

/** The refusals that may mean the user is no longer a manager of the site, so the site has to be read again to tell. */
export const needsSiteRead = (kind: MemberError): boolean => kind === 'forbidden' || kind === 'notFound' || kind === 'unclear';

/**
 * What a refusal means once the site has been read again. `role` is the user's role in the site ('' for none), null
 * when the site is gone or hidden from them, undefined when it could not be read. A user who is no manager (any
 * more) has lost their rights, whatever the repository said; one who still is keeps the refusal, and an unclear one
 * is most likely the rule that a site needs a manager.
 */
export function memberOutcome(kind: MemberError, role: string | null | undefined): MemberOutcome {
  if (!needsSiteRead(kind)) return kind;
  if (role === undefined) return kind === 'unclear' ? 'failed' : kind;
  return role === 'SiteManager' ? kind : 'lostRights';
}
