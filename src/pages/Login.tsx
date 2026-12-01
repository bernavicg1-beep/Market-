import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Button, Field, IconButton, Input, Notice } from '../components/ui';
import { Icon } from '../components/Icon';
import { useApp } from '../state/AppContext';
import { completePasswordReset, requestPasswordReset, signInWithOAuth } from '../appwrite/auth';
import { OAuthProvider } from 'appwrite';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function Login() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { signIn, authBusy, authConfigured, showToast } = useApp();

  const [email, setEmail] = useState(() => localStorage.getItem('camiguin_remember_email') || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [sendingReset, setSendingReset] = useState(false);
  const [rememberMe, setRememberMe] = useState(() => Boolean(localStorage.getItem('camiguin_remember_email')));

  // Appwrite recovery links return to /login?userId=…&secret=…
  const resetUserId = params.get('userId');
  const resetSecret = params.get('secret');
  const inResetMode = Boolean(resetUserId && resetSecret);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [resetting, setResetting] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);
    setInfo(null);

    if (!EMAIL_PATTERN.test(email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    try {
      const result = await signIn(email, password);
      if (result.ok) {
        if (rememberMe) {
          localStorage.setItem('camiguin_remember_email', email);
        } else {
          localStorage.removeItem('camiguin_remember_email');
        }
        navigate('/home', { replace: true });
        return;
      }
      setError(result.error ?? 'Sign-in failed. Please try again.');
    } catch (unexpected) {
      // Never leave the button silent: show whatever went wrong.
      setError(unexpected instanceof Error ? unexpected.message : 'Sign-in failed. Please try again.');
    }
  };

  const forgotPassword = async () => {
    setError(null);
    setInfo(null);

    if (!EMAIL_PATTERN.test(email)) {
      setError('Type your email address above first, then tap “Forgot password?”.');
      return;
    }

    setSendingReset(true);
    const result = await requestPasswordReset(email);
    setSendingReset(false);

    if (result.ok) {
      setInfo(`Recovery email sent to ${email}. Open the link on this device to set a new password.`);
    } else {
      setError(result.error ?? 'Could not send the recovery email.');
    }
  };

  const submitReset = async (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError('Use at least 8 characters for the new password.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('The two passwords do not match.');
      return;
    }

    setResetting(true);
    const result = await completePasswordReset(resetUserId!, resetSecret!, newPassword);
    setResetting(false);

    if (result.ok) {
      showToast('Password updated — sign in with the new password', 'success');
      navigate('/login', { replace: true });
    } else {
      setError(result.error ?? 'Could not reset the password. The link may have expired.');
    }
  };

  if (inResetMode) {
    return (
      <div className="app-shell">
        <div className="auth">
          <div className="row row--between">
            <button type="button" className="icon-btn" aria-label="Back" onClick={() => navigate('/login')}>
              <Icon name="chevronLeft" size={22} />
            </button>
            <span className="badge badge--ocean">Password reset</span>
          </div>

          <div className="auth__head">
            <h1 className="h1">Choose a new password</h1>
            <p className="muted">Your recovery link is valid for one hour.</p>
          </div>

          <form className="auth__form" onSubmit={submitReset}>
            <Field label="New password" hint="At least 8 characters." htmlFor="reset-password">
              <Input
                id="reset-password"
                type="password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                autoComplete="new-password"
                placeholder="New password"
              />
            </Field>

            <Field label="Confirm new password" htmlFor="reset-password-2">
              <Input
                id="reset-password-2"
                type="password"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
                placeholder="Repeat the password"
              />
            </Field>

            {error ? <Notice tone="danger">{error}</Notice> : null}

            <Button type="submit" variant="accent" size="lg" block disabled={resetting}>
              {resetting ? 'Updating…' : 'Update password'}
            </Button>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <div className="auth">
        <div className="row row--between">
          <button type="button" className="icon-btn" aria-label="Back" onClick={() => navigate('/welcome')}>
            <Icon name="chevronLeft" size={22} />
          </button>
          <button type="button" className="link" onClick={() => navigate('/home')}>
            Skip
          </button>
        </div>

        <div className="auth__brand">
          <span className="brand-mark">COM</span>
          <div>
            <p className="tiny" style={{ letterSpacing: '0.14em', textTransform: 'uppercase' }}>
              Camiguin Online Market
            </p>
            <p className="h2">Welcome back</p>
          </div>
        </div>

        <form className="auth__form" onSubmit={submit}>
          <Field label="Email address" htmlFor="login-email">
            <Input
              id="login-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@camiguinmarket.ph"
              autoComplete="email"
            />
            <label style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 4 }}>
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => {
                  if (e.target.checked) {
                    localStorage.setItem('camiguin_remember_email', email);
                  } else {
                    localStorage.removeItem('camiguin_remember_email');
                  }
                  setRememberMe(e.target.checked);
                }}
              /> Remember me
            </label>
          </Field>

          <Field label="Password" htmlFor="login-password">
            <div style={{ position: 'relative' }}>
              <Input
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                placeholder="At least 6 characters"
                autoComplete="current-password"
                style={{ paddingRight: 48 }}
              />
              <span style={{ position: 'absolute', right: 4, top: 3 }}>
                <IconButton
                  icon={showPassword ? 'eye' : 'lock'}
                  label={showPassword ? 'Hide password' : 'Show password'}
                  onClick={() => setShowPassword((current) => !current)}
                />
              </span>
            </div>
          </Field>

          {error ? <Notice tone="danger">{error}</Notice> : null}
          {info ? <Notice tone="green" icon="mail">{info}</Notice> : null}

          <Button type="submit" variant="primary" size="lg" block disabled={authBusy}>
            {authBusy ? 'Signing in…' : 'Sign in'}
          </Button>

          <div style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '8px 0' }}>
            <div style={{ flex: 1, height: 1, background: 'var(--line, #e0e0e0)' }} />
            <span className="tiny" style={{ color: 'var(--muted, #666)' }}>or continue with</span>
            <div style={{ flex: 1, height: 1, background: 'var(--line, #e0e0e0)' }} />
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <Button
              type="button"
              variant="outline"
              block
              onClick={() => void signInWithOAuth(OAuthProvider.Google)}
            >
              Google
            </Button>
            <Button
              type="button"
              variant="outline"
              block
              onClick={() => void signInWithOAuth(OAuthProvider.Facebook)}
            >
              Facebook
            </Button>
          </div>

          <button
            type="button"
            className="link"
            style={{ textAlign: 'center' }}
            onClick={forgotPassword}
            disabled={sendingReset}
          >
            {sendingReset ? 'Sending recovery email…' : 'Forgot your password?'}
          </button>
        </form>

        {!authConfigured ? (
          <Notice tone="warning" icon="alert">
            Appwrite is not configured. Add <code>VITE_APPWRITE_ENDPOINT</code> and{' '}
            <code>VITE_APPWRITE_PROJECT_ID</code> to <code>.env</code>, then restart the dev server.
          </Notice>
        ) : null}

        <p className="tiny" style={{ textAlign: 'center' }}>
          New here?{' '}
          <button type="button" className="link" onClick={() => navigate('/register')}>
            Create an account
          </button>
        </p>
      </div>
    </div>
  );
}
