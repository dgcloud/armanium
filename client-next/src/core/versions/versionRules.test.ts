import { describe, expect, it } from 'vitest';
import { currentVersion, isOtherType, nextVersionLabels, uniqueByLabel } from './versionRules';

describe('nextVersionLabels', () => {
  it('counts up the minor number or starts the next major one', () => {
    expect(nextVersionLabels('1.0')).toEqual({ minor: '1.1', major: '2.0' });
    expect(nextVersionLabels('1.9')).toEqual({ minor: '1.10', major: '2.0' });
    expect(nextVersionLabels('2.15')).toEqual({ minor: '2.16', major: '3.0' });
    expect(nextVersionLabels('0.1')).toEqual({ minor: '0.2', major: '1.0' });
  });
  it('goes on from 1.0 for a document that was never versioned', () => {
    expect(nextVersionLabels(null)).toEqual({ minor: '1.1', major: '2.0' });
  });
  it('gives nothing for a label it cannot read', () => {
    expect(nextVersionLabels('draft')).toEqual({ minor: '', major: '' });
  });
});

describe('isOtherType', () => {
  it('compares the extensions in any letter case', () => {
    expect(isOtherType('report.pdf', 'report-final.PDF')).toBe(false);
    expect(isOtherType('report.pdf', 'report.docx')).toBe(true);
    expect(isOtherType('notes.txt', 'notes')).toBe(true);
    expect(isOtherType('README', 'other')).toBe(false);
    expect(isOtherType('.profile', 'x.profile')).toBe(true);
  });
});

describe('currentVersion', () => {
  it('marks the newest entry, which is also the node\'s label when both are up to date', () => {
    expect(currentVersion('1.2', '1.2', '1.2')).toEqual({ current: true, guarded: true });
    expect(currentVersion('1.1', '1.2', '1.2')).toEqual({ current: false, guarded: false });
  });
  it('lets the newest entry win over an older node, and guards the node\'s label too', () => {
    expect(currentVersion('1.3', '1.3', '1.2')).toEqual({ current: true, guarded: true });
    expect(currentVersion('1.2', '1.3', '1.2')).toEqual({ current: false, guarded: true });
    expect(currentVersion('1.1', '1.3', '1.2')).toEqual({ current: false, guarded: false });
  });
  it('guards the newest entry of a node that is older than the list', () => {
    expect(currentVersion('1.3', '1.3', null)).toEqual({ current: true, guarded: true });
  });
  it('falls back to the node\'s label without a list', () => {
    expect(currentVersion('1.2', undefined, '1.2')).toEqual({ current: true, guarded: true });
  });
});

describe('uniqueByLabel', () => {
  it('keeps the first of each label in order', () => {
    expect(uniqueByLabel([{ label: '2.0' }, { label: '1.2' }, { label: '2.0' }, { label: '1.1' }]).map((v) => v.label)).toEqual(['2.0', '1.2', '1.1']);
  });
});
