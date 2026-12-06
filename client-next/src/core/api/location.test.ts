import { describe, expect, it } from 'vitest';
import { isBrowseRoot, locateNode } from './location';
import type { BrowseRoot } from './roots';

const home = { id: 'ch', name: 'Company Home' };
const sites = { id: 'ss', name: 'Sites' };
const site = { id: 'site1', name: 'demo' };
const lib = { id: 'lib', name: 'documentLibrary' };
const a = { id: 'a', name: 'A' };

describe('locateNode', () => {
  it('finds the site and a breadcrumb starting at the documentLibrary', () => {
    const r = locateNode({ id: 'b', name: 'B', pathElements: [home, sites, site, lib, a] }, 'Demo Site');
    expect(r.siteId).toBe('demo');
    expect(r.crumbs).toEqual([{ id: 'lib', name: 'Demo Site' }, a, { id: 'b', name: 'B' }]);
  });

  it('handles the documentLibrary itself (its path ends at the site)', () => {
    const r = locateNode({ ...lib, pathElements: [home, sites, site] }, 'Demo Site');
    expect(r).toEqual({ siteId: 'demo', crumbs: [{ id: 'lib', name: 'Demo Site' }] });
  });

  it('has no trail inside a site until the site title is known, so the site id is never a label', () => {
    const r = locateNode({ id: 'b', name: 'B', pathElements: [home, sites, site, lib, a] });
    expect(r).toEqual({ siteId: 'demo', crumbs: [] });
  });

  it('returns the whole path for a node outside any site', () => {
    const r = locateNode({ id: 'x', name: 'X', pathElements: [home, { id: 'uh', name: 'User Homes' }] });
    expect(r.siteId).toBeNull();
    expect(r.crumbs).toEqual([home, { id: 'uh', name: 'User Homes' }, { id: 'x', name: 'X' }]);
  });

  it('does not mistake a folder named documentLibrary elsewhere for a site library', () => {
    const r = locateNode({ id: 'x', name: 'documentLibrary', pathElements: [home, { id: 'u', name: 'Misc' }, a] });
    expect(r.siteId).toBeNull();
  });
});

describe('locateNode with Shared Files and My Files', () => {
  const uh = { id: 'uh', name: 'User Homes' };
  const shared = { id: 'sh', name: 'Shared' };
  const mine = { id: 'mine', name: 'ann' };
  const roots: BrowseRoot[] = [
    { kind: 'shared', id: 'sh', label: 'Shared Files', canCreate: true },
    { kind: 'my', id: 'mine', label: 'Mina filer', canCreate: true },
  ];

  it('starts the trail at Shared Files, labelled, for a node inside it', () => {
    const r = locateNode({ id: 'b', name: 'B', pathElements: [home, shared, a] }, undefined, roots);
    expect(r).toEqual({ siteId: null, root: 'shared', crumbs: [{ id: 'sh', name: 'Shared Files' }, a, { id: 'b', name: 'B' }] });
  });

  it('starts the trail at My Files with the label it is given, not the user id', () => {
    const r = locateNode({ id: 'b', name: 'B', pathElements: [home, uh, mine, a] }, undefined, roots);
    expect(r).toEqual({ siteId: null, root: 'my', crumbs: [{ id: 'mine', name: 'Mina filer' }, a, { id: 'b', name: 'B' }] });
  });

  it('labels the roots themselves, whose trail is the root alone', () => {
    expect(locateNode({ ...shared, pathElements: [home] }, undefined, roots)).toEqual({ siteId: null, root: 'shared', crumbs: [{ id: 'sh', name: 'Shared Files' }] });
    expect(locateNode({ ...mine, pathElements: [home, uh] }, undefined, roots)).toEqual({ siteId: null, root: 'my', crumbs: [{ id: 'mine', name: 'Mina filer' }] });
  });

  it('knows the roots by id: a renamed root is one, a folder named Shared elsewhere is not', () => {
    const renamed = locateNode({ id: 'b', name: 'B', pathElements: [home, { id: 'sh', name: 'Gemensamt' }] }, undefined, roots);
    expect(renamed.root).toBe('shared');
    const elsewhere = locateNode({ id: 'b', name: 'B', pathElements: [home, { id: 'other', name: 'Shared' }] }, undefined, roots);
    expect(elsewhere).toEqual({ siteId: null, crumbs: [home, { id: 'other', name: 'Shared' }, { id: 'b', name: 'B' }] });
  });

  it('keeps the whole path for another user\'s home, with no roots resolved, and for a site node', () => {
    const other = { id: 'other', name: 'bob' };
    const r = locateNode({ id: 'b', name: 'B', pathElements: [home, uh, other] }, undefined, roots);
    expect(r).toEqual({ siteId: null, crumbs: [home, uh, other, { id: 'b', name: 'B' }] });
    expect(locateNode({ id: 'b', name: 'B', pathElements: [home, shared] })).toEqual({ siteId: null, crumbs: [home, shared, { id: 'b', name: 'B' }] });
    expect(locateNode({ id: 'b', name: 'B', pathElements: [home, sites, site, lib, a] }, 'Demo Site', roots)).toEqual({
      siteId: 'demo', crumbs: [{ id: 'lib', name: 'Demo Site' }, a, { id: 'b', name: 'B' }],
    });
  });
});

describe('isBrowseRoot', () => {
  it('is true for a site library and false for other folders, also for ones named like a root', () => {
    expect(isBrowseRoot({ ...lib, isFolder: true, pathElements: [home, sites, site] })).toBe(true);
    expect(isBrowseRoot({ id: 'x', name: 'Shared', isFolder: true, pathElements: [home] })).toBe(false);
    expect(isBrowseRoot({ ...a, isFolder: true, pathElements: [home, sites, site, lib] })).toBe(false);
  });
});
