import { describe, expect, it } from 'vitest';
import { nameProblem, stemEnd } from './names';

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

describe('stemEnd', () => {
  it('stops before the extension of a file', () => {
    expect(stemEnd('report.pdf', true)).toBe(6);
    expect(stemEnd('archive.tar.gz', true)).toBe(11);
  });
  it('takes the whole name of a folder, a dotfile or a name without extension', () => {
    expect(stemEnd('v1.2', false)).toBe(4);
    expect(stemEnd('.hidden', true)).toBe(7);
    expect(stemEnd('README', true)).toBe(6);
  });
});
