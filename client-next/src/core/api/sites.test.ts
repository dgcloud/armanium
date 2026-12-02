import { describe, expect, it } from 'vitest';
import { arrangeSites, isSearchTerm, isVisibleSite, visibleSites, type AppSite } from './sites';

const site = (id: string, visibility = 'PUBLIC', role?: string, title = id): AppSite => ({
  id, guid: `g-${id}`, title, description: '', visibility, ...(role ? { role } : {}),
});
const ids = (sites: AppSite[]) => sites.map((s) => s.id);

describe('isVisibleSite', () => {
  it('shows public sites and the user\'s own, nothing moderated or private without membership', () => {
    expect(isVisibleSite(site('a'))).toBe(true);
    expect(isVisibleSite(site('b', 'MODERATED'))).toBe(false);
    expect(isVisibleSite(site('c', 'MODERATED', 'SiteConsumer'))).toBe(true);
    expect(isVisibleSite(site('d', 'PRIVATE'))).toBe(false);
    expect(isVisibleSite(site('e', 'PRIVATE', 'SiteManager'))).toBe(true);
  });
});

describe('isSearchTerm', () => {
  it('needs two letters or digits, as the server does', () => {
    expect(['a', ' a ', '--', ''].map(isSearchTerm)).toEqual([false, false, false, false]);
    expect(['al', 'a1', 'å-ö', ' alfa '].map(isSearchTerm)).toEqual([true, true, true, true]);
  });
});

describe('visibleSites', () => {
  it('drops duplicates across and within pages, keeping the first and the server order', () => {
    const pages = [[site('a'), site('b'), site('b')], [site('b'), site('c')]];
    expect(ids(visibleSites(pages))).toEqual(['a', 'b', 'c']);
  });

  it('hides moderated sites the user is not a member of, shows the ones they are', () => {
    const pages = [[site('a'), site('m1', 'MODERATED'), site('m2', 'MODERATED', 'SiteCollaborator')]];
    expect(ids(visibleSites(pages))).toEqual(['a', 'm2']);
  });
});

describe('arrangeSites', () => {
  const pages = [[site('a'), site('b'), site('c')], [site('d'), site('e'), site('f'), site('g')]];

  it('puts pinned sites first by title and does not repeat them below', () => {
    const pinned = [site('g', 'PUBLIC', undefined, 'Gamma'), site('b', 'PUBLIC', undefined, 'Beta')];
    const view = arrangeSites(pinned, pages, 5);
    expect(ids(view.pinned)).toEqual(['b', 'g']);
    expect(ids(view.others)).toEqual(['a', 'c', 'd', 'e', 'f']);
    expect(view.all).toBe(5);
  });

  it('shows the first five others, and how many there are in all', () => {
    const view = arrangeSites([], pages, 5);
    expect(ids(view.others)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(view.all).toBe(7);
    expect(ids(arrangeSites([], pages, 30).others)).toHaveLength(7);
  });

  it('counts only visible, de-duplicated sites and applies the limit after hiding', () => {
    const view = arrangeSites([], [[site('a'), site('m', 'MODERATED'), site('a'), site('b'), site('c')]], 2);
    expect(ids(view.others)).toEqual(['a', 'b']);
    expect(view.all).toBe(3);
  });

  it('applies the moderated rule to pinned sites too', () => {
    const view = arrangeSites([site('m', 'MODERATED'), site('p', 'MODERATED', 'SiteManager')], [], 5);
    expect(ids(view.pinned)).toEqual(['p']);
  });

  it('always lists the current site: after the others until they reach it, never twice', () => {
    const current = site('f');
    expect(ids(arrangeSites([], pages, 3, current).others)).toEqual(['a', 'b', 'c', 'f']);
    expect(ids(arrangeSites([], pages, 6, current).others)).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    expect(arrangeSites([], pages, 3, current).all).toBe(7);
    // Pinned: shown there only. Not loaded yet, or not one the user may see: as given / not at all.
    expect(ids(arrangeSites([current], pages, 3, current).others)).toEqual(['a', 'b', 'c']);
    expect(ids(arrangeSites([], [[site('a')]], 3, site('z')).others)).toEqual(['a', 'z']);
    expect(ids(arrangeSites([], [[site('a')]], 3, site('m', 'MODERATED')).others)).toEqual(['a']);
  });

  it('de-duplicates pinned sites', () => {
    expect(ids(arrangeSites([site('a'), site('a')], [], 5).pinned)).toEqual(['a']);
  });
});
