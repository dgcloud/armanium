import { errorSummary, httpStatus } from '../api/client';
import type { UploadMode } from '../api/upload';

export type WriteError =
  | 'duplicate'
  | 'locked'
  | 'forbidden'
  | 'notFound'
  | 'invalidName'
  | 'tooLarge'
  | 'quota'
  | 'network'
  | 'failed';

/**
 * Why the repository refused a change. Checked on ACS 26.1: a duplicate name and a locked node both
 * answer 409 (only the summary tells them apart); 423 is taken as locked too. 422 is an invalid
 * name, 404 a node (or, on restore, its folder) that no longer exists, 403 missing permission.
 * 413 (body too large, e.g. from a proxy) and 507 (content quota used up) are not provoked on the
 * local stack; they are taken from the HTTP standard and the repository's quota exception.
 * `network`: js-api rejects a dropped connection or a timeout with `{ error }` and no status.
 */
export function writeError(error: unknown): WriteError {
  const status = httpStatus(error);
  // The node id, not just the word: a duplicate's summary repeats the name, which may contain "lock".
  if (status === 423 || (status === 409 && /node \(id:[^)]*\) is locked/i.test(errorSummary(error)))) return 'locked';
  if (status === 409) return 'duplicate';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'notFound';
  if (status === 422) return 'invalidName';
  if (status === 413) return 'tooLarge';
  if (status === 507) return 'quota';
  if (status === undefined && (error as { error?: unknown } | null)?.error instanceof Error) return 'network';
  return 'failed';
}

/**
 * Why an upload failed. A new version (`overwrite`) never conflicts on the name, so a 409 for it is a
 * lock whatever its summary says.
 */
export function uploadError(error: unknown, mode: UploadMode): WriteError {
  const kind = writeError(error);
  return kind === 'duplicate' && mode === 'version' ? 'locked' : kind;
}
