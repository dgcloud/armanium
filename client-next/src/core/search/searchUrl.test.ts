import { describe, expect, it } from 'vitest';
import { DEFAULT_SEARCH, MAX_TEXT } from '../api/search';
import { DEFAULT_CONFIG } from '../config/config';
import { closeSearchTarget, hasFilters, isoDay, parseSearchUrl, searchUrl, toggleValue, withoutFilters } from './searchUrl';

const facets = DEFAULT_CONFIG.searchFacets;
const parse = (query: string) => parseSearchUrl(new URLSearchParams(query), facets);

describe('parseSearchUrl', () => {
  it('reads defaults from a plain query', () => {
    expect(parse('q=annual%20report')).toEqual({ ...DEFAULT_SEARCH, text: 'annual report' });
    expect(parse('')).toEqual(DEFAULT_SEARCH);
  });

  it('reads every part', () => {
    expect(parse('q=x&site=swsdp&type=folders&sort=name&f.site=a&f.site=b&f.fileType=application%2Fpdf&modified=custom&from=2024-01-01&to=2024-02-29')).toEqual({
      text: 'x', siteId: 'swsdp', root: null, type: 'folders', sort: 'name',
      filters: { site: ['a', 'b'], fileType: ['application/pdf'] },
      modified: 'custom', from: '2024-01-01', to: '2024-02-29', mine: false, locked: false,
    });
  });

  it('reads the root scope, never together with a site, and drops an unknown one', () => {
    expect(parse('q=x&root=shared')).toEqual({ ...DEFAULT_SEARCH, text: 'x', root: 'shared' });
    expect(parse('q=x&root=my').root).toBe('my');
    expect(parse('q=x&root=shared&site=swsdp')).toMatchObject({ siteId: 'swsdp', root: null });
    for (const root of ['', 'home', 'Shared', 'shared,my']) expect(parse(`q=x&root=${root}`).root, root).toBeNull();
  });

  it('cuts the text at MAX_TEXT characters', () => {
    expect(parse(`q=${'a'.repeat(MAX_TEXT + 100)}`).text).toBe('a'.repeat(MAX_TEXT));
    expect(parse(`q=${'a'.repeat(MAX_TEXT)}`).text).toHaveLength(MAX_TEXT);
  });

  it('drops what is not valid', () => {
    expect(parse('q=x&type=sites&sort=size&f.unknown=a&f.site=&f.site=a&f.site=a&modified=decade&from=2024-01-01')).toEqual({
      ...DEFAULT_SEARCH, text: 'x', filters: { site: ['a'] },
    });
    expect(parse('q=x&modified=custom&from=2023-02-29&to=24-01-01')).toMatchObject({ modified: 'custom', from: null, to: null });
    expect(parse('q=x&modified=week&from=2024-01-01')).toMatchObject({ modified: 'week', from: null });
  });

  it('ignores the date range when no modified facet is configured', () => {
    expect(parseSearchUrl(new URLSearchParams('q=x&modified=week'), []).modified).toBeNull();
  });
});

describe('searchUrl', () => {
  it('leaves defaults out', () => {
    expect(searchUrl({ ...DEFAULT_SEARCH, text: 'a b' }).toString()).toBe('q=a+b');
  });

  it('round-trips through parseSearchUrl', () => {
    const p = {
      text: 'x "y z"', siteId: 's', root: null, type: 'documents' as const, sort: 'modified' as const,
      filters: { site: ['a', 'b'], creator: ['c'] }, modified: 'custom' as const, from: '2024-01-01', to: null,
      mine: true, locked: true,
    };
    expect(parseSearchUrl(searchUrl(p), facets)).toEqual(p);
    expect(searchUrl({ ...DEFAULT_SEARCH, mine: true, locked: true }).toString()).toBe('q=&mine=1&locked=1');
    expect(parseSearchUrl(new URLSearchParams('mine=yes&locked=0'), facets)).toMatchObject({ mine: false, locked: false });
    expect(searchUrl({ ...p, modified: 'year' }).has('from')).toBe(false);
  });

  it('round-trips a root scope, as root and not site', () => {
    for (const root of ['shared', 'my'] as const) {
      const p = { ...DEFAULT_SEARCH, text: 'x', root, mine: true };
      expect(searchUrl(p).toString()).toBe(`q=x&root=${root}&mine=1`);
      expect(parseSearchUrl(searchUrl(p), facets)).toEqual(p);
    }
    // Should both be set, the site wins and the URL names only one.
    expect(searchUrl({ ...DEFAULT_SEARCH, siteId: 's', root: 'my' }).toString()).toBe('q=&site=s');
  });
});

describe('filter helpers', () => {
  it('toggles single values and drops empty facets', () => {
    const one = toggleValue(DEFAULT_SEARCH, 'site', 'a', true);
    const two = toggleValue(one, 'site', 'b', true);
    expect(two.filters).toEqual({ site: ['a', 'b'] });
    expect(toggleValue(toggleValue(two, 'site', 'a', false), 'site', 'b', false).filters).toEqual({});
    expect(toggleValue(one, 'site', 'a', true).filters).toEqual({ site: ['a'] });
  });
  it('knows whether filters are set and clears them', () => {
    const p = { ...DEFAULT_SEARCH, text: 'x', type: 'folders' as const, filters: { site: ['a'] }, modified: 'week' as const };
    expect(hasFilters(p)).toBe(true);
    expect(withoutFilters(p)).toEqual({ ...DEFAULT_SEARCH, text: 'x', type: 'folders' });
    expect(hasFilters(withoutFilters(p))).toBe(false);
    for (const quick of [{ mine: true }, { locked: true }]) {
      expect(hasFilters({ ...DEFAULT_SEARCH, ...quick })).toBe(true);
      expect(withoutFilters({ ...DEFAULT_SEARCH, ...quick })).toEqual(DEFAULT_SEARCH);
    }
  });
  it('validates days', () => {
    expect(isoDay('2024-02-29')).toBe('2024-02-29');
    expect(isoDay('2023-02-29')).toBeNull();
    expect(isoDay('2024-1-1')).toBeNull();
    expect(isoDay(null)).toBeNull();
  });
});

describe('closeSearchTarget', () => {
  it('goes back to a path of this app', () => {
    expect(closeSearchTarget({ from: '/browse/abc?sel=x' }, null)).toBe('/browse/abc?sel=x');
    expect(closeSearchTarget({ from: '/site/swsdp' }, 'other')).toBe('/site/swsdp');
  });
  it('falls back to the searched site, else the start page', () => {
    expect(closeSearchTarget(null, 'my site')).toBe('/site/my%20site');
    expect(closeSearchTarget(undefined, null)).toBe('/');
    expect(closeSearchTarget({ from: 42 }, null)).toBe('/');
  });
  it('falls back to the searched root, which has a page of its own', () => {
    expect(closeSearchTarget(null, null, 'shared')).toBe('/shared');
    expect(closeSearchTarget(undefined, null, 'my')).toBe('/my');
    expect(closeSearchTarget({ from: '/browse/abc' }, null, 'my')).toBe('/browse/abc');
    expect(closeSearchTarget(null, 's', null)).toBe('/site/s');
  });
  it('rejects anything that could leave the app or loop back into the search', () => {
    for (const from of [
      '//evil.example/x', '/\\evil.example', '/\\/evil', '/a\\b', 'https://evil.example', 'browse/x', '',
      '/a\u0000b', '/a\nb', '/a\tb', '/a\u007fb', '/search', '/search?q=x', '/search/x',
    ]) {
      expect(closeSearchTarget({ from }, 's'), JSON.stringify(from)).toBe('/site/s');
    }
    // Every accepted path stays on this origin.
    for (const from of ['/browse/x', '/site/a%2Fb', '/document/1?x=//y', '/searching']) {
      expect(new URL(closeSearchTarget({ from }, null), 'https://app.example').origin).toBe('https://app.example');
    }
  });
});
