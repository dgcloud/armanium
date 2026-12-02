import { SUPPORTED_LANGUAGES, type Language } from '../i18n/languages';

export interface AppConfig {
  appName: string;
  logoText: string;
  logoUrl: string | null;
  languages: Language[];
  defaultLanguage: Language;
  /** CSS custom property name (starts with "--") -> value. */
  theme: Record<string, string>;
}

export const DEFAULT_CONFIG: AppConfig = {
  appName: 'Alfresco Client',
  logoText: 'AC',
  logoUrl: null,
  languages: [...SUPPORTED_LANGUAGES],
  defaultLanguage: 'en',
  theme: {},
};

const isLanguage = (v: unknown): v is Language =>
  (SUPPORTED_LANGUAGES as readonly unknown[]).includes(v);

const isNonEmptyString = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

/**
 * Validates untrusted JSON field by field. Every missing or invalid field falls
 * back to its default; invalid (present but unusable) values are reported with console.warn.
 */
export function parseConfig(json: unknown): AppConfig {
  if (typeof json !== 'object' || json === null || Array.isArray(json)) {
    console.warn('app.config.json: expected an object, using defaults');
    return { ...DEFAULT_CONFIG, languages: [...DEFAULT_CONFIG.languages], theme: {} };
  }
  const raw = json as Record<string, unknown>;
  const warn = (field: string, why: string) =>
    console.warn(`app.config.json: ignoring "${field}" (${why})`);

  const str = (field: 'appName' | 'logoText'): string => {
    if (raw[field] === undefined) return DEFAULT_CONFIG[field];
    if (isNonEmptyString(raw[field])) return raw[field].trim();
    warn(field, 'expected a non-empty string');
    return DEFAULT_CONFIG[field];
  };

  let logoUrl = DEFAULT_CONFIG.logoUrl;
  if (raw.logoUrl !== undefined && raw.logoUrl !== null) {
    if (isNonEmptyString(raw.logoUrl)) logoUrl = raw.logoUrl.trim();
    else warn('logoUrl', 'expected a non-empty string or null');
  }

  let languages = [...DEFAULT_CONFIG.languages];
  if (raw.languages !== undefined) {
    const valid = Array.isArray(raw.languages)
      ? [...new Set(raw.languages.filter(isLanguage))]
      : [];
    if (!Array.isArray(raw.languages) || valid.length !== raw.languages.length) {
      warn('languages', `unsupported entries dropped, supported: ${SUPPORTED_LANGUAGES.join(', ')}`);
    }
    if (valid.length > 0) languages = valid;
  }

  let defaultLanguage: Language = languages.includes(DEFAULT_CONFIG.defaultLanguage)
    ? DEFAULT_CONFIG.defaultLanguage
    : languages[0];
  if (raw.defaultLanguage !== undefined) {
    if (isLanguage(raw.defaultLanguage) && languages.includes(raw.defaultLanguage)) {
      defaultLanguage = raw.defaultLanguage;
    } else {
      warn('defaultLanguage', 'must be one of the configured languages');
    }
  }

  const theme: Record<string, string> = {};
  if (raw.theme !== undefined) {
    if (typeof raw.theme === 'object' && raw.theme !== null && !Array.isArray(raw.theme)) {
      for (const [key, value] of Object.entries(raw.theme)) {
        if (key.startsWith('--') && typeof value === 'string') theme[key] = value;
        else warn(`theme.${key}`, 'only CSS custom properties (--name) with string values are accepted');
      }
    } else {
      warn('theme', 'expected an object');
    }
  }

  return { appName: str('appName'), logoText: str('logoText'), logoUrl, languages, defaultLanguage, theme };
}

let loaded: AppConfig = DEFAULT_CONFIG;

/** Loaded before the first render from app.config.json under the app base path. */
export async function loadConfig(): Promise<AppConfig> {
  try {
    const res = await fetch('app.config.json', { cache: 'no-cache' });
    if (res.ok) loaded = parseConfig(await res.json());
    else console.warn(`app.config.json: HTTP ${res.status}, using defaults`);
  } catch (err) {
    console.warn('app.config.json: could not be loaded, using defaults', err);
  }
  return loaded;
}

export function getConfig(): AppConfig {
  return loaded;
}
