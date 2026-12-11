import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { I18nProvider as AriaI18nProvider } from 'react-aria-components';
import { custom } from '../../custom';
import { setApiLanguage } from '../api/client';
import { getConfig } from '../config/config';
import { readStored, writeStored } from '../storage';
import { en, type Messages } from './en';
import { LANGUAGE_NAMES, matchLanguage, type Language } from './languages';
import { ptBR } from './pt-BR';
import { sv } from './sv';

export { LANGUAGE_NAMES, type Language };

const dictionaries: Record<Language, Messages> = {
  en: { ...en, ...custom.messages.en },
  sv: { ...sv, ...custom.messages.sv },
  'pt-BR': { ...ptBR, ...custom.messages['pt-BR'] },
};

export type Translate = (key: keyof Messages, vars?: Record<string, string>) => string;

const fill = (text: string, vars?: Record<string, string>) => text.replace(/\{(\w+)\}/g, (match, name: string) => vars?.[name] ?? match);

// The language in use, for `translateNow`.
let current: Language | null = null;

/** The translator of the language current now, for what ends after the component that started it has gone. */
export const translateNow: Translate = (key, vars) => fill(dictionaries[current ?? initialLanguage()][key], vars);

interface I18nState {
  language: Language;
  languages: Language[];
  setLanguage: (language: Language) => void;
  t: Translate;
}

const I18nContext = createContext<I18nState | null>(null);

function initialLanguage(): Language {
  const { languages, defaultLanguage } = getConfig();
  const stored = readStored('language') as Language | null;
  if (stored && languages.includes(stored)) return stored;
  // No (valid) choice yet: the browser's preferences decide. Not stored, so only an explicit choice sticks.
  const preferred = navigator.languages?.length ? navigator.languages : [navigator.language];
  return matchLanguage(preferred, languages) ?? defaultLanguage;
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [language, setLanguageState] = useState<Language>(() => {
    const initial = initialLanguage();
    // Must happen before any child effect issues an API call (child effects run before this
    // provider's own effects), so it cannot live in useEffect.
    setApiLanguage(initial);
    current = initial;
    return initial;
  });

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  const setLanguage = useCallback((next: Language) => {
    writeStored('language', next);
    setApiLanguage(next);
    current = next;
    // The server localises what it returns (titles, descriptions, search matching), so nothing
    // fetched in the other language may be shown: drop all data, refetch what is on screen.
    void queryClient.resetQueries();
    setLanguageState(next);
  }, [queryClient]);

  const value = useMemo<I18nState>(() => {
    const messages = dictionaries[language];
    return {
      language,
      languages: getConfig().languages,
      setLanguage,
      t: (key, vars) => fill(messages[key], vars),
    };
  }, [language, setLanguage]);

  // react-aria's own texts (e.g. the "Select" checkboxes of lists) follow the UI language, not the browser's.
  return (
    <I18nContext.Provider value={value}>
      <AriaI18nProvider locale={language}>{children}</AriaI18nProvider>
    </I18nContext.Provider>
  );
}

function useI18n(): I18nState {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useT/useLanguage must be used inside I18nProvider');
  return ctx;
}

export const useT = (): Translate => useI18n().t;

export function useLanguage() {
  const { language, languages, setLanguage } = useI18n();
  return { language, languages, setLanguage };
}
