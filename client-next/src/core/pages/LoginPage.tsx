import { useState, type FormEvent } from 'react';
import { Button, Form, Input, Label, TextField } from 'react-aria-components';
import { useAuth } from '../auth/AuthContext';
import { getConfig } from '../config/config';
import { useT } from '../i18n';

export function LoginPage() {
  const t = useT();
  const { login } = useAuth();
  const config = getConfig();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(username.trim(), password);
    } catch (err) {
      const status = (err as { status?: number })?.status;
      setError(status === 401 || status === 403 ? t('loginError') : t('loginNetworkError'));
      setBusy(false);
    }
  };

  return (
    <main className="login-page">
      <Form className="login-card" onSubmit={submit}>
        <div className="login-logo" aria-hidden="true">
          {config.logoUrl ? <img src={config.logoUrl} alt="" /> : config.logoText}
        </div>
        <h1>{config.appName}</h1>
        <p className="subtitle">{t('loginSubtitle')}</p>
        <TextField className="field" name="username" autoComplete="username" autoFocus value={username} onChange={setUsername}>
          <Label>{t('username')}</Label>
          <Input />
        </TextField>
        <TextField className="field" name="password" type="password" autoComplete="current-password" value={password} onChange={setPassword}>
          <Label>{t('password')}</Label>
          <Input />
        </TextField>
        {error && <div role="alert" className="login-error">{error}</div>}
        <Button className="login-submit" type="submit" isDisabled={busy || !username || !password}>
          {busy ? t('loggingIn') : t('loginButton')}
        </Button>
      </Form>
    </main>
  );
}
