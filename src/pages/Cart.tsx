import { useNavigate } from 'react-router-dom';
import { AppHeader, Page } from '../components/AppShell';
import { Button, Card, EmptyState, Notice } from '../components/ui';
import { Icon } from '../components/Icon';
import { formatPeso } from '../lib/format';
import { useApp } from '../state/AppContext';

export function Cart() {
  const navigate = useNavigate();
  const { cartItems, subtotal, deliveryFee, setQuantity, removeFromCart, clearCart, showToast } = useApp();
  const total = cartItems.length > 0 ? subtotal + deliveryFee : 0;

  return (
    <Page header={<AppHeader title="Your cart" subtitle={`${cartItems.length} product lines`} back />}>
      {cartItems.length === 0 ? (
        <EmptyState
          icon="cart"
          title="Your cart is empty"
          body="Add lanzones, pastel or a handmade bag and it will show up here."
          action={{ label: 'Start shopping', onClick: () => navigate('/home') }}
        />
      ) : (
        <div className="stack">
          <Card>
            {cartItems.map((line) => (
              <div key={line.product.id} className="line-item">
                <div className="line-item__media">
                  <img src={line.product.photos[0]} alt={line.product.title} />
                </div>
                <div className="line-item__body">
                  <p className="line-item__title">{line.product.title}</p>
                  <p className="tiny" style={{ marginTop: 3 }}>
                    {formatPeso(line.product.price)} each
                  </p>
                  <div className="row" style={{ marginTop: 8, gap: 8 }}>
                    <div className="stepper">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        onClick={() => setQuantity(line.product.id, line.quantity - 1)}
                      >
                        <Icon name="minus" size={14} />
                      </button>
                      <span>{line.quantity}</span>
                      <button
                        type="button"
                        aria-label="Increase quantity"
                        onClick={() => setQuantity(line.product.id, line.quantity + 1)}
                      >
                        <Icon name="plus" size={14} />
                      </button>
                    </div>
                    <button
                      type="button"
                      className="link"
                      style={{ color: 'var(--muted)' }}
                      onClick={() => {
                        removeFromCart(line.product.id);
                        showToast('Item removed from cart');
                      }}
                    >
                      Remove
                    </button>
                  </div>
                </div>
                <p className="money" style={{ fontSize: 14 }}>
                  {formatPeso(line.lineTotal)}
                </p>
              </div>
            ))}
          </Card>

          <Card>
            <p className="h3" style={{ marginBottom: 12 }}>
              Order summary
            </p>
            <div className="stack stack--sm">
              <div className="summary-row">
                <span>Subtotal</span>
                <span className="summary-row__value">{formatPeso(subtotal)}</span>
              </div>
              <div className="summary-row">
                <span>Island delivery</span>
                <span className="summary-row__value">{formatPeso(deliveryFee)}</span>
              </div>
              <div className="summary-row summary-row--total">
                <span>Total</span>
                <span className="summary-row__value">{formatPeso(total)}</span>
              </div>
            </div>
          </Card>

          <Notice icon="truck">
            Delivery fee is a flat island rate in this preview. Seller pickup can waive it once pickup pins
            arrive in Part 10.
          </Notice>

          <Button variant="accent" size="lg" block onClick={() => navigate('/checkout')}>
            Proceed to checkout
            <Icon name="arrowRight" size={18} />
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              clearCart();
              showToast('Cart cleared');
            }}
          >
            Clear cart
          </Button>
        </div>
      )}
    </Page>
  );
}
