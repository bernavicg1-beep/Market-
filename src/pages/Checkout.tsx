import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppHeader, Page } from '../components/AppShell';
import { Button, Card, EmptyState, Field, Input, Notice, Textarea } from '../components/ui';
import { Icon } from '../components/Icon';
import { formatPeso } from '../lib/format';
import { useApp } from '../state/AppContext';
import type { PaymentMethod } from '../types';

export function Checkout() {
  const navigate = useNavigate();
  const { cartItems, subtotal, deliveryFee, placeOrder, user } = useApp();
  const [payment, setPayment] = useState<PaymentMethod>('gcash');
  const [address, setAddress] = useState(user?.location ?? 'Mambajao, Camiguin');
  const [notes, setNotes] = useState('');
  const [gcashRef, setGcashRef] = useState('');
  const [error, setError] = useState<string | null>(null);

  const sellers = Array.from(new Set(cartItems.map((line) => line.product.sellerId)));
  const isMultiSeller = sellers.length > 1;

  const total = subtotal + deliveryFee;

  if (cartItems.length === 0) {
    return (
      <Page header={<AppHeader title="Checkout" back />}>
        <EmptyState
          icon="cart"
          title="Nothing to check out"
          body="Your cart is empty. Add a product first."
          action={{ label: 'Browse products', onClick: () => navigate('/home') }}
        />
      </Page>
    );
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (address.trim().length < 6) {
      setError('Add your delivery address or pickup area.');
      return;
    }
    setError(null);
    const order = await placeOrder({ payment, address, pickupNote: notes, gcashRef });
    if (!order) {
      setError('Could not create the order. Try again.');
      return;
    }
    navigate('/orders');
  };

  return (
    <Page header={<AppHeader title="Checkout" subtitle="Confirm delivery and payment" back />}>
      <form className="stack" onSubmit={submit}>
        <Card>
          <p className="h3" style={{ marginBottom: 12 }}>
            Delivery details
          </p>
          <div className="stack stack--sm">
            <Field label="Delivery address or pickup area" htmlFor="checkout-address">
              <Input
                id="checkout-address"
                value={address}
                onChange={(event) => setAddress(event.target.value)}
                placeholder="Barangay, municipality"
              />
            </Field>
            <Field
              label="Notes for the seller"
              hint="Landmarks, preferred time, or pickup instructions."
              htmlFor="checkout-notes"
            >
              <Textarea
                id="checkout-notes"
                value={notes}
                onChange={(event) => setNotes(event.target.value)}
                placeholder="e.g. Pick up at the Catarman market stall before 4pm"
              />
            </Field>
          </div>
        </Card>

        <Card>
          <p className="h3" style={{ marginBottom: 12 }}>
            Payment method
          </p>
          <div className="stack stack--sm">
            <button
              type="button"
              className={`pay-option${payment === 'gcash' ? ' is-active' : ''}`}
              onClick={() => setPayment('gcash')}
            >
              <span className="pay-option__icon">
                <Icon name="wallet" size={19} />
              </span>
              <span className="pay-option__body">
                <span className="pay-option__title">GCash</span>
                <span className="pay-option__hint">Send payment, then upload the reference number.</span>
              </span>
              <span className="radio" />
            </button>
            <button
              type="button"
              className={`pay-option${payment === 'cash' ? ' is-active' : ''}`}
              onClick={() => setPayment('cash')}
            >
              <span className="pay-option__icon">
                <Icon name="package" size={19} />
              </span>
              <span className="pay-option__body">
                <span className="pay-option__title">Cash on pickup</span>
                <span className="pay-option__hint">Pay the seller when you collect the order.</span>
              </span>
              <span className="radio" />
            </button>
          </div>
        </Card>

        <Card>
          <p className="h3" style={{ marginBottom: 12 }}>
            Order summary
          </p>
          <div className="stack stack--sm">
            {cartItems.map((line) => (
              <div key={line.product.id} className="summary-row">
                <span style={{ flex: 1, minWidth: 0, color: 'var(--ink)' }}>
                  {line.quantity} × {line.product.title}
                </span>
                <span className="summary-row__value">{formatPeso(line.lineTotal)}</span>
              </div>
            ))}
            <div className="summary-row">
              <span>Delivery</span>
              <span className="summary-row__value">{formatPeso(deliveryFee)}</span>
            </div>
            <div className="summary-row summary-row--total">
              <span>Total</span>
              <span className="summary-row__value">{formatPeso(total)}</span>
            </div>
          </div>
        </Card>

        <Notice tone="warning" icon="alert">
          GCash sending, payment references and order documents are connected in Parts 7–8. This step
          creates a local demo order only.
        </Notice>

        {error ? <Notice tone="danger">{error}</Notice> : null}

                  {payment === 'gcash' && (
            <Card>
              <Field
                label="GCash reference number"
                hint="Enter the transaction reference from your GCash payment."
                htmlFor="gcash-ref"
              >
                <Input
                  id="gcash-ref"
                  value={gcashRef}
                  onChange={(event) => setGcashRef(event.target.value)}
                  placeholder="e.g. 1234567890"
                />
              </Field>
            </Card>
          )}

          {isMultiSeller && (
            <Notice tone="warning" icon="alert">
              Your cart contains items from {sellers.length} different sellers. Each seller will receive a separate order.
            </Notice>
          )}

          <Button type="submit" variant="accent" size="lg" block>
            <Icon name="shield" size={18} />
            Place order · {formatPeso(total)}
          </Button>
      </form>
    </Page>
  );
}
