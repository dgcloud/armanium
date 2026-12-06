import { describe, expect, it } from 'vitest';
import { can, type Operation, type PermissionNode } from './permissions';

const ALL = ['create', 'update', 'delete', 'updatePermissions'];
const sitePath = [{ id: 'ch', name: 'Company Home' }, { id: 's', name: 'Sites' }, { id: 'demo', name: 'demo' }];
const folder = (over: Partial<PermissionNode> = {}): PermissionNode => ({
  name: 'Alpha', isFolder: true, allowableOperations: ALL, isLocked: false, lockOwner: null, lockType: null,
  pathElements: [...sitePath, { id: 'lib', name: 'documentLibrary' }], ...over,
});
const doc = (over: Partial<PermissionNode> = {}) => folder({ name: 'a.pdf', isFolder: false, allowableOperations: ['update', 'delete'], ...over });
const ops: Operation[] = ['create', 'update', 'delete'];
const allowed = (node: PermissionNode, user: string | null = 'ann') => ops.filter((op) => can(node, op, user));

describe('can', () => {
  it('follows allowableOperations for folders', () => {
    expect(allowed(folder())).toEqual(['create', 'update', 'delete']);
    expect(allowed(folder({ allowableOperations: ['update', 'create'] }))).toEqual(['create', 'update']);
    expect(allowed(folder({ allowableOperations: ['delete'] }))).toEqual(['delete']);
    expect(allowed(folder({ allowableOperations: [] }))).toEqual([]);
  });

  it('never offers create on a document, whatever the server lists', () => {
    expect(allowed(doc({ allowableOperations: ALL }))).toEqual(['update', 'delete']);
    expect(allowed(doc({ allowableOperations: ['update'] }))).toEqual(['update']);
    expect(allowed(doc({ allowableOperations: [] }))).toEqual([]);
  });

  it('offers nothing but create on another user\'s items in Shared Files, as the repository lists them (ACS 26.1)', () => {
    const shared = { pathElements: [{ id: 'ch', name: 'Company Home' }, { id: 'sh', name: 'Shared' }] };
    expect(allowed(folder({ ...shared, allowableOperations: ['create'] }))).toEqual(['create']);
    expect(allowed(doc({ ...shared, allowableOperations: [] }))).toEqual([]);
    expect(allowed(doc({ ...shared, allowableOperations: ['delete', 'update', 'updatePermissions'] }))).toEqual(['update', 'delete']);
  });

  it('allows changes under the own write lock only', () => {
    const mine = { isLocked: true, lockOwner: 'ann', lockType: 'WRITE_LOCK' };
    expect(allowed(doc(mine))).toEqual(['update', 'delete']);
    expect(allowed(doc({ ...mine, allowableOperations: ['update'] }))).toEqual(['update']);
    expect(allowed(doc(mine), 'bob')).toEqual([]);
    expect(allowed(doc(mine), null)).toEqual([]);
    expect(allowed(doc({ ...mine, lockType: 'READ_ONLY_LOCK' }))).toEqual([]);
    expect(allowed(doc({ isLocked: true, lockOwner: 'bob', lockType: 'WRITE_LOCK' }))).toEqual([]);
    // An ephemeral lock may come without owner or type.
    expect(allowed(doc({ isLocked: true }))).toEqual([]);
    expect(allowed(folder({ isLocked: true, lockOwner: 'bob', lockType: 'WRITE_LOCK' }))).toEqual([]);
    expect(allowed(folder({ isLocked: true, lockOwner: 'ann', lockType: 'WRITE_LOCK' }))).toEqual(['create', 'update', 'delete']);
  });

  it('lock properties of an unlocked node do not matter', () => {
    expect(allowed(doc({ lockOwner: 'bob', lockType: 'READ_ONLY_LOCK' }))).toEqual(['update', 'delete']);
  });

  it('a site document library takes new content but is never renamed or deleted', () => {
    const lib = folder({ name: 'documentLibrary', pathElements: sitePath });
    expect(allowed(lib)).toEqual(['create']);
    // Same name elsewhere is an ordinary folder.
    expect(allowed(folder({ name: 'documentLibrary' }))).toEqual(['create', 'update', 'delete']);
  });
});
