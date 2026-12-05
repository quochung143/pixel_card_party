import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../store/auth';
import { PixelButton, PixelPanel } from '../components/pixel';
import { t as tr, useT } from '../i18n';

function useNext() {
  const [sp] = useSearchParams();
  const next = sp.get('next');
  return next && next.startsWith('/') && !next.startsWith('//') ? next : '/lobby';
}

export function LoginPage() {
  const { status, login } = useAuth();
  const nav = useNavigate();
  const next = useNext();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const t = useT();

  if (status === 'authed') return <Navigate to={next} replace />;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await login(username.trim(), password, remember);
      nav(next, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page" style={{ maxWidth: 460 }}>
      <PixelPanel title={t('Log in')}>
        <form className="stack" onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="login-username">{t('Username')}</label>
            <input
              id="login-username"
              className="px-input"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>
          <div className="field">
            <label htmlFor="login-password">{t('Password')}</label>
            <input
              id="login-password"
              className="px-input"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <label className="px-toggle small">
            <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /> {t('Remember me on this device')}
          </label>
          {error && (
            <p className="field-error" role="alert">
              {tr(error)}
            </p>
          )}
          <PixelButton type="submit" variant="green" block loading={busy} disabled={!username || !password}>
            {t('Let me in')}
          </PixelButton>
          <p className="small center">
            {t('New here?')}{' '}
            <Link to={`/register${next !== '/lobby' ? `?next=${encodeURIComponent(next)}` : ''}`}>{t('Create an account')}</Link>
          </p>
        </form>
      </PixelPanel>
    </div>
  );
}

export function RegisterPage() {
  const { status, register } = useAuth();
  const nav = useNavigate();
  const next = useNext();
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const t = useT();

  if (status === 'authed') return <Navigate to={next} replace />;

  const localError = !username
    ? null
    : !/^[a-zA-Z0-9_]{3,20}$/.test(username)
      ? t('Username: 3-20 letters, numbers or _')
      : password && password.length < 6
        ? t('Password needs at least 6 characters')
        : confirm && confirm !== password
          ? t('Passwords do not match')
          : null;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (localError) return;
    setError(null);
    setBusy(true);
    try {
      await register(username.trim(), password, displayName.trim() || username.trim(), true);
      nav(next, { replace: true });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign up failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page" style={{ maxWidth: 460 }}>
      <PixelPanel title={t('Create account')}>
        <form className="stack" onSubmit={submit} noValidate>
          <div className="field">
            <label htmlFor="reg-username">{t('Username')}</label>
            <input
              id="reg-username"
              className="px-input"
              autoComplete="username"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="reg-display">{t('Display name (optional)')}</label>
            <input
              id="reg-display"
              className="px-input"
              maxLength={24}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="reg-password">{t('Password')}</label>
            <input
              id="reg-password"
              className="px-input"
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div className="field">
            <label htmlFor="reg-confirm">{t('Confirm password')}</label>
            <input
              id="reg-confirm"
              className="px-input"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
            />
          </div>
          {(localError || error) && (
            <p className="field-error" role="alert">
              {localError ?? tr(error!)}
            </p>
          )}
          <PixelButton type="submit" variant="green" block loading={busy} disabled={!username || !password || !confirm || !!localError}>
            {t('Join the party')}
          </PixelButton>
          <p className="small center">
            {t('Already have an account?')} <Link to="/login">{t('Log in')}</Link>
          </p>
        </form>
      </PixelPanel>
    </div>
  );
}
