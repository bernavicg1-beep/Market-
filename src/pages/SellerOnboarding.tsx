import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppHeader, Page } from '../components/AppShell';
import { Button, Card, Field, Input, Notice } from '../components/ui';
import { Icon } from '../components/Icon';
import { useApp } from '../state/AppContext';

type Step = 'welcome' | 'store' | 'product' | 'done';

export function SellerOnboarding() {
  const navigate = useNavigate();
  const { user, updateProfile, showToast } = useApp();
  const [step, setStep] = useState<Step>('welcome');
  const [storeName, setStoreName] = useState('');
  const [storeLocation, setStoreLocation] = useState('');
  const [storeDescription, setStoreDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSaveStore = async () => {
    if (storeName.trim().length < 2) {
      showToast('Enter a store name');
      return;
    }
    if (storeLocation.trim().length < 2) {
      showToast('Enter your store location');
      return;
    }
    setSaving(true);
    const result = await updateProfile({ location: storeLocation });
    setSaving(false);
    if (result.ok) {
      showToast('Store profile saved', 'success');
      setStep('product');
    } else {
      showToast(result.error ?? 'Could not save store details');
    }
  };

  const steps = [
    { id: 'welcome', label: 'Welcome', done: step !== 'welcome' },
    { id: 'store', label: 'Store setup', done: step === 'product' || step === 'done' },
    { id: 'product', label: 'First product', done: step === 'done' },
    { id: 'done', label: 'Done', done: step === 'done' },
  ];

  return (
    <Page header={<AppHeader title="Seller onboarding" subtitle="Set up your store in 3 steps" />}>
      <div className="stack">
        {/* Progress indicator */}
        <div style={{ display: 'flex', gap: 8, marginBottom: 16 }}>
          {steps.map((s, i) => (
            <div key={s.id} style={{ flex: 1, textAlign: 'center' }}>
              <div
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  margin: '0 auto 4px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 12,
                  fontWeight: 600,
                  background: s.done ? 'var(--green, #22c55e)' : step === s.id ? 'var(--ocean, #0ea5e9)' : 'var(--surface-secondary, #e0e0e0)',
                  color: s.done || step === s.id ? '#fff' : 'var(--muted, #666)',
                }}
              >
                {s.done ? '✓' : i + 1}
              </div>
              <p className="tiny" style={{ color: step === s.id ? 'var(--ocean, #0ea5e9)' : 'var(--muted, #666)' }}>
                {s.label}
              </p>
            </div>
          ))}
        </div>

        {step === 'welcome' && (
          <Card tint>
            <p className="h2" style={{ marginBottom: 8 }}>Welcome, {user?.name ?? 'seller'}!</p>
            <p className="muted" style={{ marginBottom: 16 }}>
              Set up your store to start selling on Camiguin Online Market. It only takes a few minutes.
            </p>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Icon name="store" size={16} />
                <span className="tiny">Create your store profile</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Icon name="package" size={16} />
                <span className="tiny">List your first product</span>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <Icon name="checkCircle" size={16} />
                <span className="tiny">Start receiving orders</span>
              </div>
            </div>
            <Button variant="accent" size="lg" block onClick={() => setStep('store')}>
              Get started
            </Button>
          </Card>
        )}

        {step === 'store' && (
          <Card>
            <p className="h3" style={{ marginBottom: 12 }}>Set up your store</p>
            <div className="stack stack--sm">
              <Field label="Store name" htmlFor="store-name">
                <Input
                  id="store-name"
                  value={storeName}
                  onChange={(event) => setStoreName(event.target.value)}
                  placeholder="e.g. Nene's Camiguin Delicacies"
                />
              </Field>
              <Field label="Location" htmlFor="store-location">
                <Input
                  id="store-location"
                  value={storeLocation}
                  onChange={(event) => setStoreLocation(event.target.value)}
                  placeholder="e.g. Catarman, Camiguin"
                />
              </Field>
              <Field label="Store description" htmlFor="store-desc">
                <Input
                  id="store-desc"
                  value={storeDescription}
                  onChange={(event) => setStoreDescription(event.target.value)}
                  placeholder="Tell buyers what you sell"
                />
              </Field>
            </div>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <Button variant="outline" onClick={() => setStep('welcome')}>
                Back
              </Button>
              <Button variant="accent" size="lg" block disabled={saving} onClick={handleSaveStore}>
                {saving ? 'Saving…' : 'Save & continue'}
              </Button>
            </div>
          </Card>
        )}

        {step === 'product' && (
          <Card>
            <p className="h3" style={{ marginBottom: 8 }}>List your first product</p>
            <p className="tiny" style={{ marginBottom: 16 }}>
              Add a product to your store so buyers can find you. You can always add more later.
            </p>
            <Notice>
              Products go through a quick review before going live. You'll be notified when approved.
            </Notice>
            <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
              <Button variant="outline" onClick={() => setStep('store')}>
                Back
              </Button>
              <Button variant="accent" size="lg" block onClick={() => navigate('/seller/product/new')}>
                Add first product
              </Button>
            </div>
            <button
              type="button"
              className="link"
              style={{ textAlign: 'center', marginTop: 12 }}
              onClick={() => setStep('done')}
            >
              Skip for now
            </button>
          </Card>
        )}

        {step === 'done' && (
          <Card tint>
            <div style={{ textAlign: 'center' }}>
              <Icon name="checkCircle" size={48} />
              <p className="h2" style={{ marginTop: 8 }}>You're all set!</p>
              <p className="muted" style={{ marginTop: 8, marginBottom: 16 }}>
                Your store is ready. Start listing products and receive orders from Camiguin buyers.
              </p>
              <Button variant="accent" size="lg" block onClick={() => navigate('/seller')}>
                Go to seller dashboard
              </Button>
            </div>
          </Card>
        )}
      </div>
    </Page>
  );
}
