import { describe, expect, it } from 'vitest';
import { prepareFailure } from './onlineEdit';

const failed = (status: number, body: string) => Object.assign(new Error(body), { status });

describe('prepareFailure', () => {
  it('tells the plugin\'s refusals (probed on plugin 8.4.0)', () => {
    expect(prepareFailure(failed(404, '{}'))).toBe('notFound');
    expect(prepareFailure(failed(403, '{"error":"User have no read access"}'))).toBe('noAccess');
    expect(prepareFailure(failed(500, '{"error":"File type is not supported"}'))).toBe('unsupported');
  });
  it('takes anything else for a failure', () => {
    expect(prepareFailure(failed(500, '{"error":"Something else"}'))).toBe('failed');
    expect(prepareFailure(failed(502, ''))).toBe('failed');
    expect(prepareFailure(new TypeError('Failed to fetch'))).toBe('failed');
    expect(prepareFailure(undefined)).toBe('failed');
  });
});
