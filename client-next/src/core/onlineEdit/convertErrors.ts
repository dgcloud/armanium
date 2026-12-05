import { httpStatus } from '../api/client';
import { writeError } from '../actions/errors';
import type { Messages } from '../i18n/en';

export type ConvertError = 'conversion' | 'duplicate' | 'locked' | 'forbidden' | 'notFound' | 'network' | 'failed';

export const ERROR_TEXT: Record<ConvertError, keyof Messages> = {
  conversion: 'convertErrorConversion',
  duplicate: 'convertErrorDuplicate',
  locked: 'errorLockedFile',
  forbidden: 'convertErrorForbidden',
  notFound: 'errorNotFound',
  network: 'convertErrorNetwork',
  failed: 'errorFailed',
};

/**
 * Why a conversion did not end in a stored document. `step`: `convert` is the document server's part (read the
 * document, convert it, fetch the result), `version` and `document` are the two ways to store it. Checked on plugin
 * 8.4.0: a conversion the server cannot do is 500 with an HTML page, which is never shown. No status at all is a
 * dropped connection. A new document is renamed when its name is taken, so a name conflict can only be a new version's.
 */
export function convertError(error: unknown, step: 'convert' | 'version' | 'document'): ConvertError {
  const status = httpStatus(error);
  if (status === undefined) return 'network';
  if (step === 'convert') return status === 403 ? 'forbidden' : status === 404 ? 'notFound' : 'conversion';
  const kind = writeError(error);
  if (kind === 'duplicate') return step === 'version' ? 'duplicate' : 'failed';
  return kind === 'locked' || kind === 'forbidden' || kind === 'notFound' ? kind : 'failed';
}
