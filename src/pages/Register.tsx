import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Field, Input, Notice } from '../components/ui';
import { Icon } from '../components/Icon';
import { useApp } from '../state/AppContext';
import type { Role } from '../types';

export function Register() {
  const navigate = useNavigate();
  const { register, authBusy, authConfigured } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<Extract<Role, 'buyer' | 'seller'>>('buyer');
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (name.trim().length < 2) {
      setError('Enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setError('Enter a valid email address.');
      return;
    }
    if (password.length < 8) {
      setError('Use at least 8 characters for your password.');
      return;
    }
    if (!accepted) {
      setError('Please accept the marketplace rules to continue.');
      return;
    }

    setError(null);

    try {
      const result = await register({ name: name.trim(), email: email.trim(), password, phone, role });

      if (!result.ok) {
        setError(result.error ?? 'Could not create the account. Please try again.');
        return;
      }

      navigate('/onboarding', { replace: true });
    } catch (unexpected) {
      setError(unexpected instanceof Error ? unexpected.message : 'Could not create the account. Please try again.');
    }
  };

  return (
    <div className="app-shell">
      <div className="auth">
        <div className="row row--between">
          <button type="button" className="icon-btn" aria-label="Back" onClick={() => navigate('/welcome')}>
            <Icon name="chevronLeft" size={22} />
          </button>
          <span className="badge badge--ocean">Step 1 of 1</span>
        </div>

        <div className="auth__head">
          <h1 className="h1">Join the island market</h1>
          <p className="muted">
            Buy from Camiguin sellers or open your own store. One account works for both.
          </p>
        </div>

        <form className="auth__form" onSubmit={submit}>
          <Field label="Full name" htmlFor="reg-name">
            <Input
              id="reg-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Maria Santos"
              autoComplete="name"
            />
          </Field>

          <Field label="Email address" htmlFor="reg-email">
            <Input
              id="reg-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="you@camiguinmarket.ph"
              autoComplete="email"
            />
          </Field>

          <Field label="Mobile number" hint="Used for order updates and pickup coordination." htmlFor="reg-phone">
            <Input
              id="reg-phone"
              type="tel"
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
              placeholder="+63 917 000 0000"
              autoComplete="tel"
            />
          </Field>

          <Field label="Password" hint="Minimum 8 characters." htmlFor="reg-password">
            <Input
              id="reg-password"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Create a password"
              autoComplete="new-password"
            />
          </Field>

          <div className="field">
            <span className="field__label">I want to</span>
            <div className="role-pick">
              <button
                type="button"
                className={`role-option${role === 'buyer' ? ' is-active' : ''}`}
                onClick={() => setRole('buyer')}
              >
                <span className="role-option__title">Buy local</span>
                <span className="role-option__hint">Order from Camiguin stores</span>
              </button>
              <button
                type="button"
                className={`role-option${role === 'seller' ? ' is-active' : ''}`}
                onClick={() => setRole('seller')}
              >
                <span className="role-option__title">Sell my products</span>
                <span className="role-option__hint">Open a store and list items</span>
              </button>
            </div>
          </div>

          <label className="row" style={{ alignItems: 'flex-start', gap: 10, fontSize: 12, color: 'var(--muted)' }}>
            <input
              type="checkbox"
              checked={accepted}
              onChange={(event) => setAccepted(event.target.checked)}
              style={{ marginTop: 2, width: 16, height: 16 }}
            />
            <span>
              I agree to the marketplace rules: honest listings, local pickup coordination and respectful
              chat with buyers and sellers.
            </span>
          </label>

          {error ? <Notice tone="danger">{error}</Notice> : null}

          <Button type="submit" variant="accent" size="lg" block disabled={authBusy || !authConfigured}>
            {authBusy ? 'Creating account…' : 'Create account'}
          </Button>
        </form>

        {!authConfigured ? (
          <Notice tone="warning" icon="alert">
            Appwrite is not configured. Add <code>VITE_APPWRITE_ENDPOINT</code> and{' '}
            <code>VITE_APPWRITE_PROJECT_ID</code> to <code>.env</code>, then restart the dev server.
          </Notice>
        ) : (
          <Notice icon="shield">
            This creates a real Appwrite account and your profile document in the <code>users</code>{' '}
            collection. Verify your email from the profile screen to unlock the verified badge.
          </Notice>
        )}

        <p className="tiny" style={{ textAlign: 'center' }}>
          Already registered?{' '}
          <button type="button" className="link" onClick={() => navigate('/login')}>
            Sign in
          </button>
        </p>
      </div>
    </div>
  );
}
