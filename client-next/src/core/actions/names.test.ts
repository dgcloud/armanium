import { describe, expect, it } from 'vitest';
import { nameProblem } from './names';

describe('nameProblem', () => {
  it('accepts what the repository accepts', () => {
    for (const ok of ['report.pdf', ' lead', 'a..b', '.hidden', 'åäö €', '#hash%&', 'semi;colon', 'x'.repeat(2000), 'ok name']) {
      expect(nameProblem(ok), ok).toBeNull();
    }
  });
  it('requires a name', () => {
    expect(nameProblem('')).toBe('required');
    expect(nameProblem('   ')).toBe('required');
  });
  it('refuses the characters the repository refuses', () => {
    for (const c of ['"', '*', '\\', '<', '>', '?', '/', ':', '|']) expect(nameProblem(`a${c}b`), c).toBe('characters');
  });
  it('refuses a dot or space at the end', () => {
    for (const bad of ['trail.', 'trail ', '.', '..', 'ok name.']) expect(nameProblem(bad), bad).toBe('ending');
  });
});
