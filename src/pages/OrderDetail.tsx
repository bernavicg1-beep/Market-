import { useNavigate, useParams } from 'react-router-dom';
import { AppHeader, Page } from '../components/AppShell';
import { Badge, Button, Card, Notice } from '../components/ui';
import { Icon } from '../components/Icon';
import { formatDateTime, formatPeso, statusLabel, statusTone } from '../lib/format';
import { useApp } from '../state/AppContext';

export function OrderDetail() {
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  const { orders, addToCart, showToast, user, cancelOrder, threads, sendOrderLinkMessage } = useApp();

  const order = orders.find((o) => o.id === id);

  if (!order) {
    return (
      <Page header={<AppHeader title="Order detail" back />}>
        <Card>
          <Notice tone="danger">Order not found.</Notice>
        </Card>
      </Page>
    );
  }

  const canCancel = user?.role === 'buyer' && order.status !== 'cancelled' && order.status !== 'completed' && order.status !== 'shipped';

  return (
    <Page
      header={
        <AppHeader
          title={`Order ${order.code}`}
          subtitle={formatDateTime(order.createdAt)}
          back
        />
      }
    >
      <div className="stack">
        <Card>
          <div className="row row--between">
            <div>
              <p className="h3">{order.code}</p>
              <p className="tiny">{formatDateTime(order.createdAt)}</p>
            </div>
            <Badge tone={statusTone[order.status]}>{statusLabel[order.status]}</Badge>
          </div>

          <div style={{ marginTop: 12 }}>
            {order.items.map((item) => (
              <div key={item.productId} className="row" style={{ gap: 10, marginTop: 8 }}>
                <div className="line-item__media" style={{ width: 48, height: 48 }}>
                  <img src={item.photo} alt={item.title} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p className="line-item__title">{item.title}</p>
                  <p className="tiny">
                    {item.quantity} × {formatPeso(item.price)}
                  </p>
                </div>
                <p className="money" style={{ fontSize: 14 }}>
                  {formatPeso(item.price * item.quantity)}
                </p>
              </div>
            ))}
          </div>

          <div className="divider" style={{ margin: '12px 0' }} />

          <div className="stack stack--sm">
            <div className="summary-row">
              <span>Subtotal</span>
              <span className="summary-row__value">{formatPeso(order.subtotal)}</span>
            </div>
            <div className="summary-row">
              <span>Delivery fee</span>
              <span className="summary-row__value">{formatPeso(order.deliveryFee)}</span>
            </div>
            <div className="summary-row summary-row--total">
              <span>Total</span>
              <span className="summary-row__value">{formatPeso(order.total)}</span>
            </div>
          </div>
        </Card>

        <Card>
          <p className="h3" style={{ marginBottom: 10 }}>
            Payment details
          </p>
          <div className="stack stack--sm">
            <div className="summary-row">
              <span>Method</span>
              <span className="summary-row__value">
                {order.payment === 'gcash' ? 'GCash' : 'Cash on pickup'}
              </span>
            </div>
            {order.paymentReference && (
              <div className="summary-row">
                <span>Reference</span>
                <span className="summary-row__value">{order.paymentReference}</span>
              </div>
            )}
            <div className="summary-row">
              <span>Buyer</span>
              <span className="summary-row__value">{order.buyerName}</span>
            </div>
            <div className="summary-row">
              <span>Seller</span>
              <span className="summary-row__value">{order.sellerId}</span>
            </div>
            {order.deliveryAddress && (
              <div className="summary-row">
                <span>Address</span>
                <span className="summary-row__value" style={{ textAlign: 'right', maxWidth: '60%' }}>
                  {order.deliveryAddress}
                </span>
              </div>
            )}
          </div>
        </Card>

        <Card>
          <p className="h3" style={{ marginBottom: 10 }}>
            Delivery / pickup
          </p>
          <p className="tiny" style={{ display: 'flex', gap: 5, alignItems: 'flex-start' }}>
            <Icon name="mapPin" size={12} />
            {order.pickupNote}
          </p>
        </Card>

        {order.statusHistory && order.statusHistory.length > 0 && (
          <Card>
            <p className="h3" style={{ marginBottom: 10 }}>
              Status history
            </p>
            <div className="stack stack--sm">
              {order.statusHistory.map((change, index) => (
                <div key={index} className="row" style={{ gap: 8, alignItems: 'flex-start' }}>
                  <Badge tone={statusTone[change.status]}>{statusLabel[change.status]}</Badge>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p className="tiny">{formatDateTime(change.at)}</p>
                    {change.note && <p className="tiny muted">{change.note}</p>}
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

                {order.status === 'cancelled' && (
          <Notice tone="danger" icon="xCircle">
            This order was cancelled.
            {order.cancellationReason ? ` Reason: ${order.cancellationReason.replace(/_/g, ' ')}.` : ''}
            {order.cancellationNote ? ` Note: ${order.cancellationNote}` : ''}
            {order.payment === 'gcash' ? ' GCash refunds are processed within 24 hours.' : ''}
          </Notice>
        )}

        <div className="row" style={{ gap: 8 }}>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              order.items.forEach((item) => addToCart(item.productId, item.quantity));
              showToast('Items added to cart', 'success');
              navigate('/cart');
            }}
          >
            Buy again
          </Button>
          <Button variant="ghost" size="sm" onClick={() => navigate('/chats')}>
            Message seller
          </Button>
          {canCancel && (
            <Button
              variant="danger"
              size="sm"
              onClick={() => {
                const confirmed = window.confirm(
                  'Cancel this order? The seller will be notified and any GCash payment refunded within 24 hours.',
                );
                if (confirmed) {
                  cancelOrder(order.id, 'changed_mind', '');
                  showToast('Order cancelled', 'success');
                  navigate('/orders');
                }
              }}
            >
              Cancel order
            </Button>
          )}
          {/* Chat about this order — shows for active (non-final) orders */}
          {order.status !== 'cancelled' && order.status !== 'completed' && order.status !== 'shipped' && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                // Open chat about this order
                const thread = threads.find((t) => t.sellerId === order.sellerId);
                if (!thread) {
                  // Navigate to chats list
                  navigate('/chats');
                  showToast('No existing conversation with this seller', 'default');
                } else {
                  // Send order link message
                  sendOrderLinkMessage(
                    thread.id,
                    order.id,
                    order.code,
                    order.status,
                    order.total,
                    order.items.map((item) => ({ title: item.title, quantity: item.quantity, price: item.price })),
                  );
                  navigate(`/chat/${thread.id}`);
                }
              }}
            >
              <Icon name="chat" size={18} />
              Chat about this order
            </Button>
          )}
        </div>
      </div>

    </Page>
  );
}

