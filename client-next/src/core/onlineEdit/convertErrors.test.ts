import { describe, expect, it } from 'vitest';
import { convertError } from './convertErrors';

const fail = (status: number, briefSummary = '') => ({ status, message: JSON.stringify({ error: { statusCode: status, briefSummary } }) });
// The plugin answers a conversion it cannot do with an HTML page.
const html = Object.assign(new Error("<html><body>'endConvert' is false or 'fileUrl' is empty</body></html>"), { status: 500 });

describe('convertError', () => {
  it('takes any refusal of the conversion for a failed conversion, but reads and missing nodes as such', () => {
    expect(convertError(html, 'convert')).toBe('conversion');
    expect(convertError(fail(502), 'convert')).toBe('conversion');
    expect(convertError(fail(403), 'convert')).toBe('forbidden');
    expect(convertError(fail(404), 'convert')).toBe('notFound');
  });
  it('tells a name taken (a new version only) from a lock, permission and a missing node when storing', () => {
    expect(convertError(fail(409, '11020339 Name already exists in target parent: a.docx'), 'version')).toBe('duplicate');
    expect(convertError(fail(409, '11021356 Cannot perform operation since the node (id:1b84) is locked.'), 'version')).toBe('locked');
    expect(convertError(fail(403), 'version')).toBe('forbidden');
    expect(convertError(fail(403), 'document')).toBe('forbidden');
    expect(convertError(fail(404), 'document')).toBe('notFound');
    expect(convertError(fail(409, '11020373 a.docx already exists.'), 'document')).toBe('failed');
  });
  it('takes the rest for a failure, and a dropped connection (no status) for the network', () => {
    expect(convertError(fail(500), 'version')).toBe('failed');
    expect(convertError(fail(422), 'version')).toBe('failed');
    expect(convertError(new TypeError('Failed to fetch'), 'convert')).toBe('network');
    expect(convertError(new TypeError('Failed to fetch'), 'version')).toBe('network');
    expect(convertError({ error: new Error('timeout') }, 'document')).toBe('network');
  });
});
