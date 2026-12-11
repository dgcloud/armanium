export const SUPPORTED_LANGUAGES = ['en', 'sv', 'pt-BR'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];

/** Endonyms: shown untranslated so a user can always find their own language. */
export const LANGUAGE_NAMES: Record<Language, string> = {
  en: 'English',
  sv: 'Svenska',
  'pt-BR': 'Português (Brasil)',
};

/**
 * The best of `offered` for the browser's `preferred` tags, tried in their order: the same tag (any case), else the first
 * offered language with the same primary subtag (`pt-PT` gets `pt-BR`, `en-GB` gets `en`); null when none fits.
 */
export function matchLanguage(preferred: readonly string[], offered: readonly Language[]): Language | null {
  const primary = (tag: string) => tag.toLowerCase().split('-')[0];
  for (const tag of preferred) {
    const match = offered.find((l) => l.toLowerCase() === tag.toLowerCase()) ?? offered.find((l) => primary(l) === primary(tag));
    if (match) return match;
  }
  return null;
}
