import { describe, expect, it } from 'vitest';
import type { PermissionNode } from '../actions/permissions';
import { commentActions, commentText, mayComment } from './commentRules';

const node = (extra: Partial<PermissionNode> = {}): PermissionNode => ({
  name: 'a.txt', isFolder: false, allowableOperations: ['update', 'delete'], isLocked: false, lockOwner: null, lockType: null,
  pathElements: [{ id: 'lib', name: 'documentLibrary' }], ...extra,
});

describe('comment permissions', () => {
  it('adding needs update on the node; a reader may only read', () => {
    expect(mayComment(node())).toBe(true);
    expect(mayComment(node({ isFolder: true, allowableOperations: ['update', 'create'] }))).toBe(true);
    expect(mayComment(node({ allowableOperations: [] }))).toBe(false);
    expect(mayComment(node({ allowableOperations: ['delete'] }))).toBe(false);
  });
  it('a lock does not stop comments', () => {
    expect(mayComment(node({ isLocked: true, lockOwner: 'bob', lockType: 'WRITE_LOCK' }))).toBe(true);
  });
  it('never on a site\'s document library', () => {
    expect(mayComment(node({ name: 'documentLibrary', isFolder: true, pathElements: [{ id: 's', name: 'Sites' }, { id: 'x', name: 'demo' }] }))).toBe(false);
  });
  it('edit and delete per comment, as the repository says', () => {
    expect(commentActions({ canEdit: true, canDelete: true })).toEqual(['edit', 'delete']);
    expect(commentActions({ canEdit: false, canDelete: true })).toEqual(['delete']);
    expect(commentActions({ canEdit: true, canDelete: false })).toEqual(['edit']);
    expect(commentActions({ canEdit: false, canDelete: false })).toEqual([]);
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
