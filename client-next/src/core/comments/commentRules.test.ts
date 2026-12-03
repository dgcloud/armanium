import { describe, expect, it } from 'vitest';
import type { PermissionNode } from '../actions/permissions';
import { commentActions, commentText, mayComment } from './commentRules';

const node = (extra: Partial<PermissionNode> = {}): PermissionNode => ({
  name: 'a.txt', isFolder: false, allowableOperations: ['update', 'delete'], isLocked: false, lockOwner: null, lockType: null,
  pathElements: [{ id: 'lib', name: 'documentLibrary' }], ...extra,
});

describe('comment permissions', () => {
  it('adding needs update on the node; a reader may only read', () => {
    expect(mayComment(node(), 'ann')).toBe(true);
    expect(mayComment(node({ isFolder: true, allowableOperations: ['update', 'create'] }), 'ann')).toBe(true);
    expect(mayComment(node({ allowableOperations: [] }), 'ann')).toBe(false);
    expect(mayComment(node({ allowableOperations: ['delete'] }), 'ann')).toBe(false);
  });
  it('under a lock only the holder of a write lock may comment (ACS 26.1: 409 for everyone else)', () => {
    const writeLock = node({ isLocked: true, lockOwner: 'bob', lockType: 'WRITE_LOCK' });
    expect(mayComment(writeLock, 'bob')).toBe(true);
    expect(mayComment(writeLock, 'ann')).toBe(false);
    expect(mayComment(writeLock, null)).toBe(false);
    expect(mayComment(node({ isLocked: true, lockOwner: 'bob', lockType: 'READ_ONLY_LOCK' }), 'bob')).toBe(false);
    expect(mayComment(node({ isLocked: true, lockOwner: 'bob', lockType: 'READ_ONLY_LOCK', checkedOut: true }), 'bob')).toBe(false);
    expect(mayComment(node({ workingCopy: true }), 'bob')).toBe(false);
    // An expired lock (isLocked false) refuses nothing.
    expect(mayComment(node({ isLocked: false, lockOwner: 'bob', lockType: 'WRITE_LOCK' }), 'ann')).toBe(true);
  });
  it('never on a site\'s document library', () => {
    expect(mayComment(node({ name: 'documentLibrary', isFolder: true, pathElements: [{ id: 's', name: 'Sites' }, { id: 'x', name: 'demo' }] }), 'ann')).toBe(false);
  });
  it('edit and delete per comment, as the repository says', () => {
    expect(commentActions({ canEdit: true, canDelete: true }, node(), 'ann')).toEqual(['edit', 'delete']);
    expect(commentActions({ canEdit: false, canDelete: true }, node(), 'ann')).toEqual(['delete']);
    expect(commentActions({ canEdit: true, canDelete: false }, node(), 'ann')).toEqual(['edit']);
    expect(commentActions({ canEdit: false, canDelete: false }, node(), 'ann')).toEqual([]);
  });
  it('no edit or delete while a lock refuses comments', () => {
    const writeLock = node({ isLocked: true, lockOwner: 'bob', lockType: 'WRITE_LOCK' });
    expect(commentActions({ canEdit: true, canDelete: true }, writeLock, 'ann')).toEqual([]);
    expect(commentActions({ canEdit: true, canDelete: true }, writeLock, 'bob')).toEqual(['edit', 'delete']);
    expect(commentActions({ canEdit: true, canDelete: true }, node({ isLocked: true, lockOwner: 'bob', lockType: 'READ_ONLY_LOCK' }), 'bob')).toEqual([]);
  });
});

describe('comment text', () => {
  it('keeps plain text as written, markup-like characters too', () => {
    expect(commentText('a < b and <b> stays')).toBe('a < b and <b> stays');
    expect(commentText('line 1\nline 2')).toBe('line 1\nline 2');
  });
  it('turns HTML from other clients into text', () => {
    expect(commentText('<p>Looks <b>good</b> &amp; ready</p><p>Second&nbsp;line</p>')).toBe('Looks good & ready\nSecond line');
    expect(commentText('<p>x<br/>y &#228; &#x263A; &bogus;</p>')).toBe('x\ny ä ☺ &bogus;');
    expect(commentText('<p><img src=x onerror=alert(1)>hi</p>')).toBe('hi');
  });
});
