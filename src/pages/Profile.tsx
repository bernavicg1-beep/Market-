import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AppHeader, HeaderActions, Page } from '../components/AppShell';
import { Avatar, Badge, Button, Card, Field, Input, Notice } from '../components/ui';
import { Icon } from '../components/Icon';
import type { IconName } from '../components/Icon';
import { useApp } from '../state/AppContext';
import { confirmEmailVerification, sendEmailVerification, toggleMFA } from '../appwrite/auth';
import { enablePushNotifications, pushSupported } from '../lib/onesignal';

interface MenuEntry {
  label: string;
  hint?: string;
  icon: IconName;
  to: string;
}

const MENU: MenuEntry[] = [
  { label: 'My orders', hint: 'Track pickups and deliveries', icon: 'package', to: '/orders' },
  { label: 'Messages', hint: 'Chat with sellers', icon: 'chat', to: '/chats' },
  { label: 'Notifications', hint: 'Order and store updates', icon: 'bell', to: '/notifications' },
  { label: 'Seller dashboard', hint: 'Listings and sales', icon: 'store', to: '/seller' },
  { label: 'Admin dashboard', hint: 'Moderation and users', icon: 'shield', to: '/admin' },
  { label: 'Storage monitor', hint: 'Cloudinary and R2 usage', icon: 'cloud', to: '/admin/storage' },
  { label: 'Wishlist', hint: 'Saved items and restock alerts', icon: 'heart', to: '/wishlist' },
];

export function Profile() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const {
    user,
    authReady,
    signOut,
    orders,
    cartCount,
    favorites,
    showToast,
    updateProfile,
    refreshSession,
  } = useApp();

  const [editing, setEditing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [form, setForm] = useState({ name: '', phone: '', location: '' });
  const [formError, setFormError] = useState<string | null>(null);
  // Web Push needs the Notification + service worker APIs; the Android shell
  // uses the native OneSignal SDK instead.
  const pushAvailable = pushSupported();

  useEffect(() => {
    if (user) {
      setForm({ name: user.name, phone: user.phone, location: user.location });
    }
  }, [user]);

  // Appwrite verification links return to /profile?userId=…&secret=…
  useEffect(() => {
    const userId = params.get('userId');
    const secret = params.get('secret');
    if (!authReady || !user || !userId || !secret) return;

    void (async () => {
      const result = await confirmEmailVerification(userId, secret);
      if (result.ok) {
        await refreshSession();
        showToast('Email verified — thank you!', 'success');
      } else {
        showToast(result.error ?? 'Verification failed. The link may have expired.');
      }
      navigate('/profile', { replace: true });
    })();
  }, [authReady, navigate, params, refreshSession, showToast, user]);

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);

    if (form.name.trim().length < 2) {
      setFormError('Enter your full name.');
      return;
    }

    setSaving(true);
    const result = await updateProfile({
      name: form.name,
      phone: form.phone,
      location: form.location,
    });
    setSaving(false);

    if (result.ok) {
      setEditing(false);
      showToast('Profile updated', 'success');
    } else {
      setFormError(result.error ?? 'Could not update the profile.');
    }
  };

  const verifyEmail = async () => {
    setVerifying(true);
    const result = await sendEmailVerification();
    setVerifying(false);

    if (result.ok) {
      showToast('Verification email sent — check your inbox', 'success');
    } else {
      showToast(result.error ?? 'Could not send the verification email');
    }
  };

  return (
    <Page
      header={<AppHeader title="Profile" subtitle="Account, orders and settings" actions={<HeaderActions />} />}
    >
      <div className="stack">
        {user ? (
          <>
            {user.role === 'buyer' && (
              <Card>
                <div className="row row--between">
                  <div>
                    <p className="h3">Become a seller</p>
                    <p className="tiny">List products and receive orders.</p>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => navigate('/onboarding')}>
                    Enable
                  </Button>
                </div>
              </Card>
            )}
            <Card tint>
              <div className="seller-row">
                <Avatar name={user.name} size="lg" />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p className="h2">{user.name}</p>
                  <p className="tiny">{user.email}</p>
                  <div className="row row--wrap" style={{ gap: 6, marginTop: 6 }}>
                    <Badge tone={user.role === 'seller' ? 'orange' : user.role === 'admin' ? 'navy' : 'ocean'}>
                      {user.role}
                    </Badge>
                    {user.verified ? (
                      <Badge tone="green">Verified</Badge>
                    ) : (
                      <Badge tone="grey">Email unverified</Badge>
                    )}
                  </div>
                </div>
                <Button variant="outline" size="sm" onClick={() => setEditing((current) => !current)}>
                  {editing ? 'Close' : 'Edit'}
                </Button>
              </div>

              <div className="grid-3" style={{ marginTop: 14 }}>
                <div className="fact">
                  <p className="fact__value">{orders.length}</p>
                  <p className="fact__label">Orders</p>
                </div>
                <div className="fact">
                  <p className="fact__value">{favorites.length}</p>
                  <p className="fact__label">Saved</p>
                </div>
                <div className="fact">
                  <p className="fact__value">{cartCount}</p>
                  <p className="fact__label">In cart</p>
                </div>
              </div>

              <div className="row row--between" style={{ marginTop: 12 }}>
                <p className="tiny">
                  <Icon name="mapPin" size={11} /> {user.location} · Member since {user.joinedAt}
                </p>
                {!user.verified ? (
                  <button type="button" className="link" onClick={verifyEmail} disabled={verifying}>
                    {verifying ? 'Sending…' : 'Verify email'}
                  </button>
                ) : null}
              </div>
            </Card>

            {editing ? (
              <Card>
                <p className="h3" style={{ marginBottom: 12 }}>
                  Edit profile
                </p>
                <form className="stack stack--sm" onSubmit={save}>
                  <Field label="Full name" htmlFor="profile-name">
                    <Input
                      id="profile-name"
                      value={form.name}
                      onChange={(event) => setForm({ ...form, name: event.target.value })}
                      autoComplete="name"
                    />
                  </Field>
                  <Field label="Mobile number" htmlFor="profile-phone">
                    <Input
                      id="profile-phone"
                      type="tel"
                      value={form.phone}
                      onChange={(event) => setForm({ ...form, phone: event.target.value })}
                      autoComplete="tel"
                      placeholder="+63 917 000 0000"
                    />
                  </Field>
                  <Field label="Location" htmlFor="profile-location">
                    <Input
                      id="profile-location"
                      value={form.location}
                      onChange={(event) => setForm({ ...form, location: event.target.value })}
                      placeholder="Barangay, municipality"
                    />
                  </Field>

                  {formError ? <Notice tone="danger">{formError}</Notice> : null}

                  <Button type="submit" variant="ocean" block disabled={saving}>
                    {saving ? 'Saving…' : 'Save changes'}
                  </Button>
                </form>
              </Card>
            ) : null}
          </>
        ) : (
          <Card>
            <p className="h2">You are browsing as a guest</p>
            <p className="muted" style={{ marginTop: 6, marginBottom: 14 }}>
              Sign in to save favourites, place orders and chat with sellers.
            </p>
            <div className="row" style={{ gap: 10 }}>
              <Button variant="accent" block onClick={() => navigate('/login')}>
                Sign in
              </Button>
              <Button variant="outline" block onClick={() => navigate('/register')}>
                Register
              </Button>
            </div>
          </Card>
        )}

        <div className="menu-list">
          {MENU.map((entry) => (
            <button key={entry.to} type="button" className="menu-item" onClick={() => navigate(entry.to)}>
              <span className="menu-item__icon">
                <Icon name={entry.icon} size={17} />
              </span>
              <span className="menu-item__label">
                {entry.label}
                {entry.hint ? (
                  <span className="menu-item__hint" style={{ display: 'block' }}>
                    {entry.hint}
                  </span>
                ) : null}
              </span>
              <Icon name="chevronRight" size={17} />
            </button>
          ))}
        </div>

                <Card>
          <p className="h3">Two-factor authentication</p>
          <p className="tiny" style={{ marginBottom: 12 }}>
            Add an extra layer of security to your Appwrite account.
          </p>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              void (async () => {
                try {
                  await toggleMFA(!user?.mfaEnabled);
                  showToast(`MFA ${user?.mfaEnabled ? 'disabled' : 'enabled'} — ${user?.mfaEnabled ? 'authenticator removed' : 'check your authenticator app'}`, 'success');
                } catch (err) {
                  showToast(err instanceof Error ? err.message : 'Could not toggle MFA');
                }
              })();
            }}
          >
            {user?.mfaEnabled ? 'Disable MFA' : 'Enable MFA'}
          </Button>
        </Card>

        <Card>
          <div className="row row--between">
            <div>
              <p className="h3">Push notifications</p>
              <p className="tiny">
                {pushAvailable
                  ? 'Order updates and seller replies.'
                  : 'Install the Camiguin Market Android app to enable push notifications.'}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              disabled={!pushAvailable}
              onClick={() => {
                void (async () => {
                  try {
                    const granted = await enablePushNotifications();
                    showToast(
                      granted ? 'Push notifications enabled' : 'Push notifications were not enabled',
                      granted ? 'success' : 'default',
                    );
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'Could not enable notifications');
                  }
                })();
              }}
            >
              {pushAvailable ? 'Enable' : 'Unavailable'}
            </Button>
          </div>
          <div className="divider" style={{ margin: '12px 0' }} />
          <div className="row row--between">
            <div>
              <p className="h3">App version</p>
              <p className="tiny">1.0.0 · Android-first build</p>
            </div>
            <Badge tone="grey">Part 4</Badge>
          </div>
        </Card>

        {user ? (


          <Button
            variant="danger"
            block
            onClick={() => {
              void (async () => {
                await signOut();
                showToast('Signed out');
                navigate('/welcome');
              })();
            }}
          >
            <Icon name="logout" size={17} />
            Sign out
          </Button>
        ) : (
          <Button variant="outline" block onClick={() => navigate('/register')}>
            Create a Camiguin Market account
          </Button>
        )}

        <Notice icon="shield">
          Sessions and profiles are stored in Appwrite. Verify your email to show the verified badge;
          admins are assigned with the <code>admin</code> label in the Appwrite console.
        </Notice>
      </div>
    </Page>
  );
}
