import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppHeader, Page } from '../components/AppShell';
import { Badge, Button, Card, EmptyState, Field, Input, Notice, Select } from '../components/ui';
import { Icon } from '../components/Icon';
import { formatDateTime, formatPeso, statusLabel, statusTone } from '../lib/format';
import { useApp } from '../state/AppContext';
import type { CancellationReason, Order, OrderStatus } from '../types';

const FILTERS: Array<{ key: 'all' | OrderStatus; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'pending_payment', label: 'To pay' },
  { key: 'paid', label: 'Paid' },
  { key: 'preparing', label: 'Preparing' },
  { key: 'ready_for_pickup', label: 'Ready' },
  { key: 'shipped', label: 'Shipped' },
  { key: 'completed', label: 'Completed' },
  { key: 'cancelled', label: 'Cancelled' },
];

const NEXT_STATUSES: Record<OrderStatus, OrderStatus[]> = {
  pending_payment: ['paid', 'cancelled'],
  paid: ['preparing', 'cancelled'],
  preparing: ['ready_for_pickup'],
  ready_for_pickup: ['shipped', 'completed'],
  shipped: ['completed'],
  completed: [],
  cancelled: [],
};

const CANCEL_REASONS = [
  { value: 'out_of_stock', label: 'Out of stock' },
  { value: 'unable_to_fulfill', label: 'Unable to fulfill' },
  { value: 'buyer_request', label: 'Buyer requested' },
  { value: 'other', label: 'Other' },
];

export function SellerOrders() {
  const navigate = useNavigate();
  const { user, seller, orders, showToast, updateOrderStatus, cancelOrder } = useApp();
  const [filter, setFilter] = useState<'all' | OrderStatus>('all');
  const [search, setSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [cancelReason, setCancelReason] = useState<CancellationReason>('other');
  const [sellerNote, setSellerNote] = useState('');

  if (!user || user.role !== 'seller' || !seller) {
    return (
      <Page header={<AppHeader title="Seller orders" back />}>
        <Card>
          <EmptyState
            icon="store"
            title="Seller access required"
            body="Sign in as a seller to manage orders."
            action={{ label: 'Sign in', onClick: () => navigate('/login') }}
          />
        </Card>
      </Page>
    );
  }

  // Orders persisted to Appwrite store the seller's user id in seller_id;
  // local orders use the storefront id. Match both.
  const sellerIds = new Set([seller.id, seller.userId].filter(Boolean));
  const sellerOrders = orders.filter((order) => sellerIds.has(order.sellerId));
  const filtered = sellerOrders.filter((order) => {
    if (filter !== 'all' && order.status !== filter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        order.code.toLowerCase().includes(q) ||
        order.buyerName.toLowerCase().includes(q) ||
        order.items.some((item) => item.title.toLowerCase().includes(q))
      );
    }
    return true;
  });

  const handleStatusUpdate = (order: Order, newStatus: OrderStatus) => {
    updateOrderStatus(order.id, newStatus, order.buyerId, order.buyerName);
    showToast(`Order ${order.code} → ${statusLabel[newStatus]}`, 'success');
  };

  const handleCancel = (order: Order) => {
    cancelOrder(order.id, cancelReason, sellerNote);
    showToast(`Order ${order.code} cancelled`, 'success');
    setSelectedOrder(null);
    setSellerNote('');
  };

  return (
    <Page
      header={<AppHeader title="Seller orders" subtitle={`${sellerOrders.length} orders`} back />}
    >
      <div className="stack">
        {/* Search */}
        <Field label="Search orders" htmlFor="order-search">
          <Input
            id="order-search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Order code, buyer name, or product..."
          />
        </Field>

        {/* Filters */}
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

        {filtered.length === 0 ? (
          <EmptyState
            icon="package"
            title="No orders here yet"
            body="New orders from buyers will appear here."
            action={{ label: 'Back to dashboard', onClick: () => navigate('/seller') }}
          />
        ) : (
          <div className="stack">
            {filtered.map((order) => {
              const nextStatuses = NEXT_STATUSES[order.status] ?? [];
              return (
                <Card key={order.id} className="order-card">
                  <div className="order-card__head">
                    <div>
                      <p className="order-card__code">{order.code}</p>
                      <p className="tiny">{formatDateTime(order.createdAt)}</p>
                    </div>
                    <Badge tone={statusTone[order.status]}>{statusLabel[order.status]}</Badge>
                  </div>

                  <div className="row row--between" style={{ marginTop: 8 }}>
                    <div>
                      <p className="h3">{order.buyerName}</p>
                      <p className="tiny">{order.items.length} item{order.items.length > 1 ? 's' : ''}</p>
                    </div>
                    <span className="money">{formatPeso(order.total)}</span>
                  </div>

                  {order.items.map((item) => (
                    <div key={item.productId} className="row" style={{ gap: 10, marginTop: 6 }}>
                      <div className="line-item__media" style={{ width: 36, height: 36 }}>
                        <img src={item.photo} alt={item.title} />
                      </div>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <p className="line-item__title" style={{ fontSize: 13 }}>{item.title}</p>
                        <p className="tiny">{item.quantity} × {formatPeso(item.price)}</p>
                      </div>
                    </div>
                  ))}

                  <p className="tiny" style={{ marginTop: 8, display: 'flex', gap: 5, alignItems: 'flex-start' }}>
                    <Icon name="mapPin" size={12} />
                    {order.pickupNote}
                  </p>

                  {order.statusHistory && order.statusHistory.length > 0 && (
                    <div style={{ marginTop: 12 }}>
                      <p className="tiny" style={{ fontWeight: 600, marginBottom: 4 }}>Timeline</p>
                      <div className="stack stack--sm">
                        {order.statusHistory.map((change, index) => (
                          <div key={index} className="row" style={{ gap: 6, fontSize: 12 }}>
                            <Badge tone={statusTone[change.status]}>{statusLabel[change.status]}</Badge>
                            <span className="muted">{formatDateTime(change.at)}</span>
                            {change.note && <span className="muted">· {change.note}</span>}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {nextStatuses.length > 0 && (
                    <div className="row" style={{ gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                      {nextStatuses.map((ns) => (
                        <Button
                          key={ns}
                          variant={ns === 'cancelled' ? 'danger' : 'ocean'}
                          size="sm"
                          onClick={() => handleStatusUpdate(order, ns)}
                        >
                          {statusLabel[ns]}
                        </Button>
                      ))}
                      {selectedOrder?.id !== order.id && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setSelectedOrder(order)}
                        >
                          Cancel with reason
                        </Button>
                      )}
                    </div>
                  )}

                  {selectedOrder?.id === order.id && (
                    <div className="stack stack--sm" style={{ marginTop: 10, padding: 10, background: 'var(--surface-alt)', borderRadius: 8 }}>
                      <Field label="Cancel reason" htmlFor="cancel-reason">
                        <Select
                          id="cancel-reason"
                          value={cancelReason}
                          onChange={(e) => setCancelReason(e.target.value as CancellationReason)}
                        >
                          {CANCEL_REASONS.map((r) => (
                            <option key={r.value} value={r.value}>{r.label}</option>
                          ))}
                        </Select>
                      </Field>
                      <Field label="Note to buyer" htmlFor="seller-note">
                        <Input
                          id="seller-note"
                          value={sellerNote}
                          onChange={(e) => setSellerNote(e.target.value)}
                          placeholder="e.g. Item is out of stock, will refund within 24h"
                        />
                      </Field>
                      <div className="row" style={{ gap: 8 }}>
                        <Button variant="danger" size="sm" onClick={() => handleCancel(order)}>
                          Confirm cancel
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setSelectedOrder(null)}>
                          Back
                        </Button>
                      </div>
                    </div>
                  )}
                </Card>
              );
            })}
          </div>
        )}

        <Notice icon="truck">
          Status updates notify the buyer via push notification. Payments and courier tracking arrive in Parts 7–8.
        </Notice>
      </div>
    </Page>
  );
}
