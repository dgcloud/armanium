import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Button, Form, Input, Label, TextField } from 'react-aria-components';
import { useAuth } from '../auth/AuthContext';
import { OidcError } from '../auth/oidc';
import { getConfig } from '../config/config';
import { useT, type Translate } from '../i18n';
import { useDocumentTitle } from './PageHeading';

function ssoErrorText(t: Translate, error: unknown): string {
  if (!(error instanceof OidcError)) return t('loginNetworkError');
  if (error.kind === 'unreachable') return t('loginSsoUnreachable');
  if (error.kind === 'refused') return t('loginSsoRefused', { detail: error.detail });
  if (error.kind === 'repository') return t('loginSsoRepository', { status: error.detail });
  return t('loginSsoInvalid');
}

export function LoginPage() {
  const t = useT();
  const { login, loginWithSso, loginError } = useAuth();
  const config = getConfig();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const sso = config.auth.type === 'oidc';
  useDocumentTitle(t('loginButton'));
  const submitRef = useRef<HTMLButtonElement>(null);
  // The button is disabled while signing in, which drops keyboard focus: give it back when that fails.
  useEffect(() => {
    if (error && document.activeElement === document.body) submitRef.current?.focus();
  }, [error]);

  // In SSO mode the page is left for the provider's sign-in page, so busy stays on unless that fails.
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await (sso ? loginWithSso() : login(username.trim(), password));
    } catch (err) {
      const status = (err as { status?: number })?.status;
      setError(sso ? ssoErrorText(t, err) : status === 401 || status === 403 ? t('loginError') : t('loginNetworkError'));
      setBusy(false);
    }
  };

  const shown = error ?? (loginError ? ssoErrorText(t, loginError) : null);

  return (
    <main className="login-page">
      <Form className="login-card" onSubmit={submit}>
        <div className="login-logo" aria-hidden="true">
          {config.logoUrl ? <img src={config.logoUrl} alt="" /> : config.logoText}
        </div>
        <h1>{config.appName}</h1>
        <p className="subtitle">{t('loginSubtitle')}</p>
        {!sso && (
          <>
            <TextField className="field" name="username" autoComplete="username" autoFocus value={username} onChange={setUsername}>
              <Label>{t('username')}</Label>
              <Input />
            </TextField>
            <TextField className="field" name="password" type="password" autoComplete="current-password" value={password} onChange={setPassword}>
              <Label>{t('password')}</Label>
              <Input />
            </TextField>
          </>
        )}
        {shown && <div role="alert" className="login-error">{shown}</div>}
        <Button ref={submitRef} className="login-submit" type="submit" isDisabled={busy || (!sso && (!username || !password))}>
          {busy ? t('loggingIn') : t(sso ? 'loginSso' : 'loginButton')}
        </Button>
      </Form>
    </main>
  );
}
