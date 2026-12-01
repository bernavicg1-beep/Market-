import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AppHeader, Page } from '../components/AppShell';
import { Button, Card, Notice } from '../components/ui';
import { useApp } from '../state/AppContext';
import { sendEmailVerification, confirmEmailVerification } from '../appwrite/auth';

export function Onboarding() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { user, authReady, showToast, signOut, refreshSession, updateProfile } = useApp();
  const [verifying, setVerifying] = useState(false);
  const [enablingSeller, setEnablingSeller] = useState(false);
  const [sellerEnabled, setSellerEnabled] = useState(user?.role === 'seller');

  // Handle email verification callback (Appwrite sends userId + secret as query params)
  useEffect(() => {
    const userId = params.get('userId');
    const secret = params.get('secret');
    if (!userId || !secret || !user) return;

    void (async () => {
      const result = await confirmEmailVerification(userId, secret);
      if (result.ok) {
        await refreshSession();
        showToast('Email verified — thank you!', 'success');
        navigate('/onboarding', { replace: true });
      } else {
        showToast(result.error ?? 'Verification failed. The link may have expired.');
      }
    })();
  }, [params, user, refreshSession, showToast, navigate]);

  useEffect(() => {
    if (!authReady) return;
    if (!user) {
      navigate('/welcome', { replace: true });
      return;
    }
    if (user.verified) {
      navigate(user.role === 'seller' ? '/seller' : '/home', { replace: true });
    }
  }, [user, authReady, navigate]);

  const sendVerification = async () => {
    setVerifying(true);
    const result = await sendEmailVerification();
    setVerifying(false);
    if (result.ok) {
      showToast('Verification email sent — check your inbox', 'success');
    } else {
      showToast(result.error ?? 'Could not send the verification email');
    }
  };

  const enableSeller = async () => {
    if (!user) return;
    setEnablingSeller(true);
    try {
      // Update the user's role to 'seller' (creates seller profile in Appwrite)
      const result = await updateProfile({ role: 'seller' });
      if (result.ok && result.user) {
        setSellerEnabled(true);
        showToast('Seller profile ready', 'success');
      } else {
        showToast(result.error ?? 'Could not enable seller profile');
      }
    } finally {
      setEnablingSeller(false);
    }
  };

  if (!authReady || !user) {
    return null;
  }

  return (
    <Page
      header={<AppHeader title="Welcome to Camiguin Market" subtitle="Complete your setup" />}
    >
      <div className="stack">
        <Card tint>
          <div className="seller-row">
            <div>
              <p className="h2">{user.name}</p>
              <p className="tiny">{user.email}</p>
              <div className="row row--wrap" style={{ gap: 6, marginTop: 6 }}>
                <span className="badge badge--ocean">{user.role}</span>
                {user.verified ? (
                  <span className="badge badge--green">Verified</span>
                ) : (
                  <span className="badge badge--grey">Email unverified</span>
                )}
              </div>
            </div>
          </div>
        </Card>

        {!user.verified && (
          <Card>
            <p className="h3" style={{ marginBottom: 8 }}>Verify your email</p>
            <p className="tiny" style={{ marginBottom: 12 }}>
              Check your inbox for a verification link. Until your email is verified, some actions are limited.
            </p>
            <Button variant="ocean" block onClick={sendVerification} disabled={verifying}>
              {verifying ? 'Sending…' : 'Resend verification email'}
            </Button>
          </Card>
        )}

        {!sellerEnabled && (
          <Card>
            <p className="h3" style={{ marginBottom: 8 }}>Enable seller profile</p>
            <p className="tiny" style={{ marginBottom: 12 }}>
              Want to list products? Enable a seller profile so you can create listings and receive orders.
            </p>
            <Button variant="outline" block onClick={enableSeller} disabled={enablingSeller}>
              {enablingSeller ? 'Setting up…' : 'Enable seller profile'}
            </Button>
          </Card>
        )}

        {sellerEnabled && (
          <Notice tone="green" icon="checkCircle">
            Seller profile ready — you can now list products.
          </Notice>
        )}

        <div className="row row--between" style={{ marginTop: 16 }}>
          <Button variant="outline" onClick={() => navigate('/home')}>
            Browse as guest
          </Button>
          <Button variant="ghost" onClick={signOut}>
            Sign out
          </Button>
        </div>
      </div>
    </Page>
  );
}
