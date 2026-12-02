import { describe, expect, it } from 'vitest';
import { locateNode } from './location';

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
