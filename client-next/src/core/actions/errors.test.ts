import { describe, expect, it } from 'vitest';
import { uploadError, writeError } from './errors';

// The shape js-api rejects with: the response body as text in `message`.
const fail = (status: number, briefSummary = '') => ({ status, message: JSON.stringify({ error: { statusCode: status, briefSummary } }) });

describe('writeError', () => {
  it('tells a duplicate from a lock by the 409 summary', () => {
    expect(writeError(fail(409, '11020335 Duplicate child name not allowed: ok name'))).toBe('duplicate');
    expect(writeError(fail(409, '11020339 Name already exists in target parent: OK NAME'))).toBe('duplicate');
    expect(writeError(fail(409, '11021356 Cannot perform operation since the node (id:1b84) is locked.'))).toBe('locked');
    expect(writeError({ status: 409, message: 'not json' })).toBe('duplicate');
    // An upload's duplicate names the file, which may contain the word.
    expect(writeError(fail(409, '11020373 lock is locked.txt already exists.'))).toBe('duplicate');
  });
  it('maps the other statuses', () => {
    expect(writeError(fail(423))).toBe('locked');
    expect(writeError(fail(403))).toBe('forbidden');
    expect(writeError(fail(404))).toBe('notFound');
    expect(writeError(fail(422, 'Found 1 integrity violations'))).toBe('invalidName');
    expect(writeError(fail(413))).toBe('tooLarge');
    expect(writeError(fail(507))).toBe('quota');
    expect(writeError(fail(500))).toBe('failed');
    expect(writeError(new Error('network'))).toBe('failed');
  });
  it('tells a dropped connection from other failures by the js-api shape', () => {
    expect(writeError({ error: new Error('Network request failed') })).toBe('network');
    expect(writeError({ error: new Error('Request timed out') })).toBe('network');
    expect(writeError({ error: new Error('x'), status: 500 })).toBe('failed');
    expect(writeError(null)).toBe('failed');
  });
});

describe('uploadError', () => {
  it('takes any 409 of a new version for a lock, and keeps a new document\'s duplicate', () => {
    expect(uploadError(fail(409, '11020373 a.txt already exists.'), 'version')).toBe('locked');
    expect(uploadError(fail(409, '11020373 a.txt already exists.'), 'create')).toBe('duplicate');
    expect(uploadError(fail(409, '11020373 a.txt already exists.'), 'rename')).toBe('duplicate');
    expect(uploadError(fail(409, '11021356 Cannot perform operation since the node (id:1b84) is locked.'), 'version')).toBe('locked');
    expect(uploadError(fail(403), 'version')).toBe('forbidden');
    expect(uploadError(fail(404), 'version')).toBe('notFound');
  });
});
