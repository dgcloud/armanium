import { useState, type FormEvent } from 'react';
import { Button, Form, Input, TextField, ToggleButton, ToggleButtonGroup } from 'react-aria-components';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../auth/AuthContext';
import { getConfig } from '../config/config';
import { LANGUAGE_NAMES, useLanguage, useT, type Language } from '../i18n';

export function Header() {
  const t = useT();
  const config = getConfig();
  const { user, logout } = useAuth();
  const { language, languages, setLanguage } = useLanguage();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');

  const search = (e: FormEvent) => {
    e.preventDefault();
    const q = query.trim();
    if (q) navigate(`/search?q=${encodeURIComponent(q)}`);
  };

  return (
    <header className="app-header">
      <div className="brand">
        <div className="logo" aria-hidden="true">
          {config.logoUrl ? <img src={config.logoUrl} alt="" /> : config.logoText}
        </div>
        <span className="app-name">{config.appName}</span>
      </div>

      <Form className="header-search" role="search" onSubmit={search}>
        <TextField aria-label={t('searchLabel')} value={query} onChange={setQuery}>
          <Input type="search" placeholder={t('searchPlaceholder')} />
        </TextField>
        <Button type="submit" className="header-search-btn">{t('searchButton')}</Button>
      </Form>

      {languages.length > 1 && (
        <ToggleButtonGroup
          className="lang-switch"
          aria-label={t('language')}
          selectionMode="single"
          disallowEmptySelection
          selectedKeys={[language]}
          onSelectionChange={(keys) => {
            const next = [...keys][0] as Language | undefined;
            if (next) setLanguage(next);
          }}
        >
          {languages.map((code) => (
            <ToggleButton key={code} id={code} lang={code}>
              {code.toUpperCase()}
              {/* WCAG 2.5.3: the accessible name must start with the visible text. */}
              <span className="visually-hidden"> – {LANGUAGE_NAMES[code]}</span>
            </ToggleButton>
          ))}
        </ToggleButtonGroup>
      )}

      <span className="user-name">{user?.displayName}</span>
      <Button className="header-icon-btn" aria-label={t('logout')} onPress={() => void logout()}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M12 3v9" />
          <path d="M6.5 7.5a8 8 0 1 0 11 0" />
        </svg>
      </Button>
    </header>
  );
}
