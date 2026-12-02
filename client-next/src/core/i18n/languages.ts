export const SUPPORTED_LANGUAGES = ['en', 'sv'] as const;
export type Language = (typeof SUPPORTED_LANGUAGES)[number];

/** Endonyms: shown untranslated so a user can always find their own language. */
export const LANGUAGE_NAMES: Record<Language, string> = { en: 'English', sv: 'Svenska' };
