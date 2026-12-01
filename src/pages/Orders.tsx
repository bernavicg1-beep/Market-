import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppHeader, HeaderActions, Page } from '../components/AppShell';
import { Badge, Card, EmptyState, Notice } from '../components/ui';
import { Icon } from '../components/Icon';
import { formatDateTime, formatPeso, statusLabel, statusTone } from '../lib/format';
import { useApp } from '../state/AppContext';
import type { OrderStatus } from '../types';

const FILTERS: Array<{ key: 'all' | OrderStatus; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'pending_payment', label: 'To pay' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'ready_for_pickup', label: 'Ready for pickup' },
  { key: 'shipped', label: 'On the way' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
];

const TIMELINE = ['Placed', 'Paid', 'Prepared', 'Ready for pickup', 'On the way', 'Delivered'];

const progressFor = (status: OrderStatus): number => {
  switch (status) {
    case 'pending_payment':
      return 0;
    case 'paid':
      return 1;
    case 'preparing':
      return 2;
    case 'ready_for_pickup':
      return 3;
    case 'shipped':
      return 4;
    case 'completed':
      return 5;
    default:
      return 0;
  }
};

export function Orders() {
  const navigate = useNavigate();
  const { orders, addToCart, showToast, user, updateOrderStatus, cancelOrder } = useApp();
  const [filter, setFilter] = useState<'all' | OrderStatus>('all');

  const visible = filter === 'all' ? orders : orders.filter((order) => order.status === filter);

  return (
    <Page
      header={<AppHeader title="My orders" subtitle={`${orders.length} orders`} back actions={<HeaderActions showBell={false} />} />}
    >
      <div className="stack">
        <div className="pill-row">
          {FILTERS.map((option) => (
            <button
              key={option.key}
              type="button"
              className={`chip${filter === option.key ? ' is-active' : ''}`}
              onClick={() => setFilter(option.key)}
            >
              {option.label}
            </button>
          ))}
        </div>

        {visible.length === 0 ? (
          <EmptyState
            icon="package"
            title="No orders here yet"
            body="Orders you place will show up with live status and pickup details."
            action={{ label: 'Start shopping', onClick: () => navigate('/home') }}
          />
        ) : (
          <div className="stack">
            {visible.map((order) => {
              const step = progressFor(order.status);
              return (
                <Card key={order.id} className="order-card">
                  <div className="order-card__head">
                    <div>
                      <button
                        type="button"
                        className="link"
                        style={{ padding: 0, fontWeight: 600 }}
                        onClick={() => navigate(`/order/${order.id}`)}
                      >
                        {order.code}
                      </button>
                      <p className="tiny">{formatDateTime(order.createdAt)}</p>
                    </div>
                    <Badge tone={statusTone[order.status]}>{statusLabel[order.status]}</Badge>
                  </div>

                  {order.items.map((item) => (
                    <div key={item.productId} className="row" style={{ gap: 10 }}>
                      <div className="line-item__media" style={{ width: 46, height: 46 }}>
                        <img src={item.photo} alt={item.title} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p className="line-item__title">{item.title}</p>
                        <p className="tiny">
                          {item.quantity} × {formatPeso(item.price)}
                        </p>
                      </div>
                    </div>
                  ))}

                  {order.status !== 'cancelled' ? (
                    <div className="timeline">
                      {TIMELINE.map((label, index) => (
                        <div key={label} className={`timeline__step${index <= step ? ' is-done' : ''}`}>
                          <span className="timeline__dot" />
                          <span className="timeline__label">{label}</span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <Notice tone="danger" icon="xCircle">
                      This order was cancelled. Any GCash payment is refunded within 24 hours.
                    </Notice>
                  )}

                  <div className="row row--between">
                    <span className="tiny">
                      {order.payment === 'gcash' ? 'GCash' : 'Cash on pickup'} · {formatPeso(order.total)}
                    </span>
                    <div className="row" style={{ gap: 8 }}>
                      <button
                        type="button"
                        className="link"
                        onClick={() => {
                          order.items.forEach((item) => addToCart(item.productId, item.quantity));
                          showToast('Items added to cart', 'success');
                          navigate('/cart');
                        }}
                      >
                        Buy again
                      </button>
                      <button
                        type="button"
                        className="link"
                        onClick={() => navigate('/chats')}
                      >
                        Message seller
                      </button>
                    </div>
                  </div>

                                   {(
                    user?.role === 'admin' ||
                    user?.role === 'seller' ||
                    (user?.role === 'buyer' && order.status !== 'cancelled' && order.status !== 'completed')
                  ) && (
                    <div className="row row--between" style={{ marginTop: 8, gap: 8 }}>
                      {user?.role === 'buyer' && order.status !== 'cancelled' && order.status !== 'completed' ? (
                        <button
                          type="button"
                          className="link"
                          style={{ color: 'var(--danger, #c0392b)' }}
                          onClick={() => {
                            const confirmed = window.confirm(
                              'Cancel this order? The seller will be notified and any GCash payment refunded within 24 hours.',
                            );
                            if (confirmed) {
                              cancelOrder(order.id, 'changed_mind', '');
                              showToast('Order cancelled', 'success');
                            }
                          }}
                        >
                          Cancel order
                        </button>
                      ) : (
                        <button
                          type="button"
                          className="link"
                          onClick={() => {
                            const newStatus = order.status === 'completed' ? 'pending_payment' : 'completed';
                            updateOrderStatus(order.id, newStatus, order.buyerId, order.buyerName);
                            showToast('Order status updated', 'success');
                          }}
                        >
                          Update status
                        </button>
                      )}
                    </div>
                  )}

                  <p className="tiny" style={{ display: 'flex', gap: 5, alignItems: 'flex-start' }}>
                    <Icon name="mapPin" size={12} />
                    {order.pickupNote}
                  </p>
                </Card>
              );
            })}
          </div>
        )}

        <Notice icon="truck">
          Live courier tracking, seller order management and status updates are connected in Part 8.
        </Notice>
      </div>
    </Page>
  );
}
