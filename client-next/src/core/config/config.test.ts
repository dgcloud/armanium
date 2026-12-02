import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CONFIG, parseConfig } from './config';

let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
  warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

describe('parseConfig', () => {
  it('accepts a valid config unchanged', () => {
    const json = {
      appName: 'Archive',
      logoText: 'AR',
      logoUrl: 'logo.svg',
      languages: ['sv', 'en'],
      defaultLanguage: 'sv',
      theme: { '--header-bg': '#003300', '--primary': '#005500' },
    };
    expect(parseConfig(json)).toEqual(json);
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
});
