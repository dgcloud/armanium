import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, parseConfig } from './config';

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

describe('parseConfig', () => {
  it('takes a forms config path next to the app and refuses others', () => {
    expect(parseConfig({ formsConfig: 'forms/customer.forms.json' }).formsConfig).toBe('forms/customer.forms.json');
    for (const bad of ['https://evil.example/f.json', '/abs.json', '../up.json', 'forms.txt', 7]) {
      expect(parseConfig({ formsConfig: bad }).formsConfig).toBe('forms.config.json');
    }
    expect(warn).toHaveBeenCalledTimes(5);
  });

  it('has online editing off unless switched on, and refuses anything but a boolean', () => {
    expect(DEFAULT_CONFIG.onlineEdit).toEqual({ enabled: false });
    expect(parseConfig({ onlineEdit: { enabled: true } }).onlineEdit).toEqual({ enabled: true });
    expect(warn).not.toHaveBeenCalled();
    for (const bad of [true, 'yes', null, [], {}, { enabled: 'true' }]) {
      expect(parseConfig({ onlineEdit: bad }).onlineEdit).toEqual({ enabled: false });
    }
    expect(warn).toHaveBeenCalledTimes(6);
  });

  it('lets administrators create sites unless the group is changed, emptied or null', () => {
    expect(DEFAULT_CONFIG.sites).toEqual({ createGroup: 'GROUP_ALFRESCO_ADMINISTRATORS' });
    expect(parseConfig({ sites: { createGroup: 'GROUP_site_creators' } }).sites).toEqual({ createGroup: 'GROUP_site_creators' });
    // The prefix may be left out; spaces around are ignored.
    expect(parseConfig({ sites: { createGroup: ' site_creators ' } }).sites).toEqual({ createGroup: 'GROUP_site_creators' });
    for (const nobody of [null, '', '  ']) expect(parseConfig({ sites: { createGroup: nobody } }).sites).toEqual({ createGroup: null });
    expect(parseConfig({ sites: {} }).sites).toEqual(DEFAULT_CONFIG.sites);
    expect(warn).not.toHaveBeenCalled();
    for (const bad of [true, 'x', null, [], { createGroup: 7 }, { createGroup: ['a'] }]) {
      expect(parseConfig({ sites: bad }).sites).toEqual(DEFAULT_CONFIG.sites);
    }
    expect(warn).toHaveBeenCalledTimes(6);
  });

  it('shows Shared Files and My Files unless switched off, and refuses anything but a boolean', () => {
    expect(DEFAULT_CONFIG.roots).toEqual({ sharedFiles: true, myFiles: true });
    expect(parseConfig({ roots: { myFiles: false } }).roots).toEqual({ sharedFiles: true, myFiles: false });
    expect(parseConfig({ roots: { sharedFiles: false, myFiles: false } }).roots).toEqual({ sharedFiles: false, myFiles: false });
    expect(parseConfig({ roots: {} }).roots).toEqual(DEFAULT_CONFIG.roots);
    expect(warn).not.toHaveBeenCalled();
    for (const bad of [true, 'no', null, []]) expect(parseConfig({ roots: bad }).roots).toEqual(DEFAULT_CONFIG.roots);
    expect(warn).toHaveBeenCalledTimes(4);
    // A bad value falls back for its own field only.
    expect(parseConfig({ roots: { sharedFiles: 'no', myFiles: false } }).roots).toEqual({ sharedFiles: true, myFiles: false });
    expect(warn).toHaveBeenCalledTimes(5);
  });

  it('accepts a valid config unchanged', () => {
    const json = {
      appName: 'Archive',
      logoText: 'AR',
      logoUrl: 'logo.svg',
      languages: ['sv', 'en'],
      defaultLanguage: 'sv',
      theme: { '--header-bg': '#003300', '--primary': '#005500' },
    };
    // searchFacets, formsConfig, onlineEdit, sites, roots and auth were added later; leaving them out keeps the defaults.
    expect(parseConfig(json)).toEqual({
      ...json, searchFacets: DEFAULT_CONFIG.searchFacets, formsConfig: 'forms.config.json', onlineEdit: { enabled: false }, sites: DEFAULT_CONFIG.sites,
      roots: DEFAULT_CONFIG.roots, auth: { type: 'basic' },
    });
    expect(warn).not.toHaveBeenCalled();
  });

  it('uses defaults for missing fields without warning', () => {
    expect(parseConfig({})).toEqual(DEFAULT_CONFIG);
    expect(warn).not.toHaveBeenCalled();
  });

  it('uses defaults and warns when the root is not an object', () => {
    for (const bad of [null, 'text', 42, []]) {
      expect(parseConfig(bad)).toEqual(DEFAULT_CONFIG);
    }
    expect(warn).toHaveBeenCalledTimes(4);
  });

  it('falls back per field for invalid values and warns for each', () => {
    const config = parseConfig({
      appName: 42,
      logoText: '  ',
      logoUrl: 7,
      languages: 'sv',
      defaultLanguage: 'de',
      theme: 'dark',
    });
    expect(config).toEqual(DEFAULT_CONFIG);
    expect(warn).toHaveBeenCalledTimes(6);
  });

  it('keeps valid fields when others are invalid', () => {
    const config = parseConfig({ appName: 'Archive', logoText: null });
    expect(config.appName).toBe('Archive');
    expect(config.logoText).toBe(DEFAULT_CONFIG.logoText);
  });

  it('accepts null logoUrl', () => {
    expect(parseConfig({ logoUrl: null }).logoUrl).toBeNull();
    expect(warn).not.toHaveBeenCalled();
  });

  it('drops unsupported and duplicate languages', () => {
    const config = parseConfig({ languages: ['sv', 'de', 'sv'], defaultLanguage: 'sv' });
    expect(config.languages).toEqual(['sv']);
    expect(config.defaultLanguage).toBe('sv');
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('falls back to the default languages when none are valid', () => {
    expect(parseConfig({ languages: [] }).languages).toEqual(DEFAULT_CONFIG.languages);
    expect(parseConfig({ languages: ['de'] }).languages).toEqual(DEFAULT_CONFIG.languages);
  });

  it('requires defaultLanguage to be one of the configured languages', () => {
    const config = parseConfig({ languages: ['sv'], defaultLanguage: 'en' });
    expect(config.defaultLanguage).toBe('sv');
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('picks the first configured language when the built-in default is not configured', () => {
    expect(parseConfig({ languages: ['sv'] }).defaultLanguage).toBe('sv');
  });

  it('rejects theme keys that are not CSS custom properties', () => {
    const config = parseConfig({
      theme: { '--primary': '#111', color: 'red', 'background-image': 'url(x)', '--n': 5 },
    });
    expect(config.theme).toEqual({ '--primary': '#111' });
    expect(warn).toHaveBeenCalledTimes(3);
  });

  describe('searchFacets', () => {
    it('defaults to site, file type, modified, creator and tags', () => {
      expect(DEFAULT_CONFIG.searchFacets.map((f) => [f.id, f.field, f.size])).toEqual([
        ['site', 'SITE', 5],
        ['fileType', 'content.mimetype', 5],
        ['modified', 'cm:modified', 5],
        ['creator', 'creator', 5],
        ['tags', 'TAG', 5],
      ]);
    });

    it('accepts built-in and field facets in the given order, with sizes', () => {
      const config = parseConfig({
        searchFacets: [
          { type: 'creator', size: 3 },
          { type: 'field', field: 'cm:author', label: { en: 'Author', sv: 'Författare' }, size: 10 },
          { type: 'modified' },
        ],
      });
      expect(config.searchFacets).toEqual([
        { id: 'creator', kind: 'creator', field: 'creator', size: 3 },
        { id: 'cm:author', kind: 'field', field: 'cm:author', size: 10, label: { en: 'Author', sv: 'Författare' } },
        { id: 'modified', kind: 'modified', field: 'cm:modified', size: 5 },
      ]);
      expect(warn).not.toHaveBeenCalled();
    });

    it('allows no facets at all', () => {
      expect(parseConfig({ searchFacets: [] }).searchFacets).toEqual([]);
      expect(warn).not.toHaveBeenCalled();
    });

    it('falls back to the defaults when it is not an array', () => {
      expect(parseConfig({ searchFacets: { type: 'site' } }).searchFacets).toEqual(DEFAULT_CONFIG.searchFacets);
      expect(warn).toHaveBeenCalledTimes(1);
    });

    it('drops invalid entries and keeps the valid ones, warning for each', () => {
      const config = parseConfig({
        searchFacets: [
          'site',
          { type: 'colour' },
          { type: 'field', field: 'cm:author OR TEXT', label: { en: 'Author' } },
          { type: 'field', field: 'cm:author' },
          { type: 'field', field: 'cm:author', label: { de: 'Autor' } },
          { type: 'site' },
          { type: 'site' },
          { type: 'creator', size: 0 },
          { type: 'fileType', size: 26 },
        ],
      });
      expect(config.searchFacets.map((f) => [f.id, f.size])).toEqual([['site', 5], ['creator', 5], ['fileType', 5]]);
      expect(warn).toHaveBeenCalledTimes(8);
    });

    it('rejects inherited object names as a facet type', () => {
      expect(parseConfig({ searchFacets: [{ type: 'toString' }, { type: 'constructor' }] }).searchFacets).toEqual([]);
      expect(warn).toHaveBeenCalledTimes(2);
    });

    it('keeps only label texts of supported languages', () => {
      const [facet] = parseConfig({ searchFacets: [{ type: 'field', field: 'my:prop', label: { sv: 'Egen', de: 'Eigen', en: '' } }] }).searchFacets;
      expect(facet.label).toEqual({ sv: 'Egen' });
    });
  });

  describe('auth', () => {
    const issuer = 'https://idp.example.com/realms/acme';

    it('is password login by default and when asked for', () => {
      expect(parseConfig({}).auth).toEqual({ type: 'basic' });
      expect(parseConfig({ auth: { type: 'basic' } }).auth).toEqual({ type: 'basic' });
      expect(warn).not.toHaveBeenCalled();
    });

    it('takes an oidc block with defaults for scope and logout', () => {
      expect(parseConfig({ auth: { type: 'oidc', oidc: { issuer, clientId: ' app ' } } }).auth).toEqual({
        type: 'oidc', oidc: { issuer, clientId: 'app', scope: 'openid profile email', logout: 'local' },
      });
      expect(parseConfig({ auth: { type: 'oidc', oidc: { issuer: 'http://localhost:8180/realms/x', clientId: 'app', scope: 'openid api', logout: 'idp' } } }).auth)
        .toEqual({ type: 'oidc', oidc: { issuer: 'http://localhost:8180/realms/x', clientId: 'app', scope: 'openid api', logout: 'idp' } });
      expect(warn).not.toHaveBeenCalled();
    });

    it('falls back to password login when the oidc block is unusable', () => {
      for (const bad of [
        'oidc', { type: 'saml' }, { type: 'oidc' }, { type: 'oidc', oidc: { clientId: 'app' } },
        { type: 'oidc', oidc: { issuer: 'http://idp.example.com', clientId: 'app' } },
        { type: 'oidc', oidc: { issuer: 'javascript:alert(1)', clientId: 'app' } },
        { type: 'oidc', oidc: { issuer, clientId: ' ' } },
      ]) {
        expect(parseConfig({ auth: bad }).auth).toEqual({ type: 'basic' });
      }
      expect(warn).toHaveBeenCalledTimes(7);
    });

    it('keeps the oidc block but defaults a bad scope or logout', () => {
      const { auth } = parseConfig({ auth: { type: 'oidc', oidc: { issuer, clientId: 'app', scope: 7, logout: 'everywhere' } } });
      expect(auth).toEqual({ type: 'oidc', oidc: { issuer, clientId: 'app', scope: 'openid profile email', logout: 'local' } });
      expect(warn).toHaveBeenCalledTimes(2);
    });
  });
});
