import { describe, expect, it } from 'vitest';
import { applyChange, groupQuery } from './permissions';

const allowed = (authorityId: string, name: string) => ({ authorityId, name, accessStatus: 'ALLOWED' });
const denied = (authorityId: string, name: string) => ({ authorityId, name, accessStatus: 'DENIED' });

describe('applyChange', () => {
  const local = [allowed('ann', 'Editor'), allowed('ann', 'Consumer'), denied('bob', 'Consumer'), allowed('GROUP_x', 'Collaborator')];

  it('adds an allowed entry at the end, once', () => {
    expect(applyChange(local, { kind: 'add', authorityId: 'cid', role: 'Consumer' })).toEqual([...local, allowed('cid', 'Consumer')]);
    expect(applyChange(local, { kind: 'add', authorityId: 'ann', role: 'Editor' })).toEqual(local);
    // Denied for bob is a different entry: allowing it adds one.
    expect(applyChange(local, { kind: 'add', authorityId: 'bob', role: 'Consumer' })).toEqual([...local, allowed('bob', 'Consumer')]);
  });

  it('removes exactly the entry, keeping the same authority with another role or status', () => {
    expect(applyChange(local, { kind: 'remove', entry: allowed('ann', 'Editor') })).toEqual([allowed('ann', 'Consumer'), denied('bob', 'Consumer'), allowed('GROUP_x', 'Collaborator')]);
    expect(applyChange(local, { kind: 'remove', entry: denied('bob', 'Consumer') })).toEqual([allowed('ann', 'Editor'), allowed('ann', 'Consumer'), allowed('GROUP_x', 'Collaborator')]);
  });

  it('is null (nothing to write) when the entry to change or remove is gone or changed meanwhile', () => {
    expect(applyChange(local, { kind: 'remove', entry: allowed('zed', 'Editor') })).toBeNull();
    expect(applyChange(local, { kind: 'remove', entry: allowed('bob', 'Consumer') })).toBeNull();
    expect(applyChange([], { kind: 'role', entry: allowed('ann', 'Editor'), role: 'Consumer' })).toBeNull();
    // Same authority and role, other access status: not the entry that was shown.
    expect(applyChange(local, { kind: 'role', entry: allowed('bob', 'Consumer'), role: 'Editor' })).toBeNull();
    expect(applyChange(local, { kind: 'role', entry: allowed('GROUP_x', 'Coordinator'), role: 'Consumer' })).toBeNull();
  });

  it('changes a role; one that the authority holds already is not doubled', () => {
    expect(applyChange(local, { kind: 'role', entry: allowed('GROUP_x', 'Collaborator'), role: 'Coordinator' }))
      .toEqual([allowed('ann', 'Editor'), allowed('ann', 'Consumer'), denied('bob', 'Consumer'), allowed('GROUP_x', 'Coordinator')]);
    expect(applyChange(local, { kind: 'role', entry: allowed('ann', 'Editor'), role: 'Consumer' }))
      .toEqual([allowed('ann', 'Consumer'), denied('bob', 'Consumer'), allowed('GROUP_x', 'Collaborator')]);
  });

  it('sends only the entry fields, whatever else the row carries', () => {
    const row = { ...allowed('GROUP_x', 'Collaborator'), displayName: 'X', isGroup: true };
    expect(applyChange(local, { kind: 'role', entry: row, role: 'Editor' })?.at(-1)).toEqual(allowed('GROUP_x', 'Editor'));
  });
});

describe('groupQuery', () => {
  it('matches display name words and ids, without site groups', () => {
    expect(groupQuery('team')).toBe('TYPE:"cm:authorityContainer" AND (cm:authorityDisplayName:"team*" OR cm:authorityName:"*team*") AND NOT cm:authorityName:"GROUP_site_*"');
  });

  it('keeps the user from adding wildcards or leaving the phrase', () => {
    expect(groupQuery(' a*b? "c\\ ')).toBe('TYPE:"cm:authorityContainer" AND (cm:authorityDisplayName:"a b \\"c\\\\*" OR cm:authorityName:"*a b \\"c\\\\*") AND NOT cm:authorityName:"GROUP_site_*"');
  });
});
