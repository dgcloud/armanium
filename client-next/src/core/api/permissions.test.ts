import { describe, expect, it } from 'vitest';
import { applyChange, groupQuery, peopleQuery } from './permissions';

const allowed = (authorityId: string, name: string) => ({ authorityId, name, accessStatus: 'ALLOWED' });
const denied = (authorityId: string, name: string) => ({ authorityId, name, accessStatus: 'DENIED' });

describe('applyChange', () => {
  const local = [allowed('ann', 'Editor'), allowed('ann', 'Consumer'), denied('bob', 'Consumer'), allowed('GROUP_x', 'Collaborator')];

  it('adds an allowed entry at the end', () => {
    expect(applyChange(local, { kind: 'add', authorityId: 'cid', role: 'Consumer' })).toEqual([...local, allowed('cid', 'Consumer')]);
    expect(applyChange(local, { kind: 'add', authorityId: 'ann', role: 'Coordinator' })).toEqual([...local, allowed('ann', 'Coordinator')]);
  });

  it('is null (nothing to write) when the authority already holds the role, allowed or denied', () => {
    expect(applyChange(local, { kind: 'add', authorityId: 'ann', role: 'Editor' })).toBeNull();
    // The repository refuses ALLOWED beside DENIED of the same role (400 "Duplicate node permissions").
    expect(applyChange(local, { kind: 'add', authorityId: 'bob', role: 'Consumer' })).toBeNull();
    expect(applyChange(local, { kind: 'role', entry: allowed('ann', 'Editor'), role: 'Consumer' })).toBeNull();
    const withDenied = [allowed('ann', 'Editor'), denied('ann', 'Consumer')];
    expect(applyChange(withDenied, { kind: 'role', entry: allowed('ann', 'Editor'), role: 'Consumer' })).toBeNull();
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

  it('changes a role', () => {
    expect(applyChange(local, { kind: 'role', entry: allowed('GROUP_x', 'Collaborator'), role: 'Coordinator' }))
      .toEqual([allowed('ann', 'Editor'), allowed('ann', 'Consumer'), denied('bob', 'Consumer'), allowed('GROUP_x', 'Coordinator')]);
    expect(applyChange(local, { kind: 'role', entry: allowed('ann', 'Editor'), role: 'Collaborator' }))
      .toEqual([allowed('ann', 'Consumer'), denied('bob', 'Consumer'), allowed('GROUP_x', 'Collaborator'), allowed('ann', 'Collaborator')]);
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
    expect(groupQuery(' a*b? c ')).toBe('TYPE:"cm:authorityContainer" AND (cm:authorityDisplayName:"a b c*" OR cm:authorityName:"*a b c*") AND NOT cm:authorityName:"GROUP_site_*"');
  });

  it('removes double quotes and backslashes, which make the repository answer 500', () => {
    expect(groupQuery('rea" ser\\')).toBe(groupQuery('rea ser'));
    expect(groupQuery('re"a\\b')).toBe(groupQuery('reab'));
  });
});

describe('peopleQuery', () => {
  it('needs every word at the start of the first name, last name or user name', () => {
    const word = (w: string) => `(cm:firstName:"${w}*" OR cm:lastName:"${w}*" OR cm:userName:"${w}*")`;
    expect(peopleQuery('User Reader')).toBe(`TYPE:"cm:person" AND ${word('User')} AND ${word('Reader')}`);
    expect(peopleQuery('  user   rea ')).toBe(`TYPE:"cm:person" AND ${word('user')} AND ${word('rea')}`);
  });

  it('splits at wildcards as the group query does', () => {
    expect(peopleQuery('a*b c')).toBe(peopleQuery('a b c'));
  });

  it('removes double quotes and backslashes, which make the repository answer 500', () => {
    expect(peopleQuery('rea" ser\\')).toBe(peopleQuery('rea ser'));
    expect(peopleQuery('re"a\\b')).toBe(peopleQuery('reab'));
    expect(peopleQuery('rea" ser')).toBe('TYPE:"cm:person" AND (cm:firstName:"rea*" OR cm:lastName:"rea*" OR cm:userName:"rea*") AND (cm:firstName:"ser*" OR cm:lastName:"ser*" OR cm:userName:"ser*")');
  });
});
