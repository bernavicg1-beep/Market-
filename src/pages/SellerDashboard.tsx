import { useNavigate } from 'react-router-dom';
import { AppHeader, Page } from '../components/AppShell';
import { Badge, Button, Card, EmptyState, Notice, SectionHeader, Stat } from '../components/ui';
import { Icon } from '../components/Icon';
import type { IconName } from '../components/Icon';
import { formatDate, formatPeso, statusLabel, statusTone } from '../lib/format';
import { useApp } from '../state/AppContext';
import type { Order, OrderStatus } from '../types';

/** Mirrors the allowed transitions in SellerOrders so the dashboard can
 * advance an order without leaving the page. */
const NEXT_STATUSES: Record<OrderStatus, OrderStatus[]> = {
  pending_payment: ['paid', 'cancelled'],
  paid: ['preparing', 'cancelled'],
  preparing: ['ready_for_pickup'],
  ready_for_pickup: ['shipped', 'completed'],
  shipped: ['completed'],
  completed: [],
  cancelled: [],
};

interface QuickAction {
  label: string;
  icon: IconName;
  tint: 'ocean' | 'orange' | 'green' | 'navy';
  to: string;
}

const formatCount = (value: number): string => new Intl.NumberFormat('en-PH').format(value);

export function SellerDashboard() {
  const navigate = useNavigate();
  const { user, seller, updateProfile, products, orders, showToast, updateOrderStatus } = useApp();

  if (!user) {
    return (
      <Page header={<AppHeader title="Seller dashboard" back />}>
        <Card>
          <EmptyState
            icon="store"
            title="Sign in to sell"
            body="Create an account or sign in to open your Camiguin storefront."
            action={{ label: 'Sign in', onClick: () => navigate('/login') }}
          />
        </Card>
        <Notice icon="lock">
          Seller accounts are Appwrite users with <code>role = seller</code> — no separate password.
        </Notice>
      </Page>
    );
  }

  if (user.role !== 'seller' || !seller) {
    return (
      <Page header={<AppHeader title="Seller dashboard" back />}>
        <Card>
          <EmptyState
            icon="store"
            title="Become a seller"
            body="Switch this account to a seller profile to open a storefront, list products and receive orders. You can switch back any time."
            action={{
              label: 'Enable seller profile',
              onClick: () => {
                void (async () => {
                  const result = await updateProfile({ role: 'seller' });
                  showToast(
                    result.ok ? 'Seller profile enabled' : result.error ?? 'Could not enable seller profile',
                    result.ok ? 'success' : 'default',
                  );
                })();
              },
            }}
          />
        </Card>
        <Notice icon="store">
          Storefront details, pickup pin and product media are configured in Part 6.
        </Notice>
      </Page>
    );
  }

  const listings = products.filter((product) => product.sellerId === seller.id);
  // Persisted orders carry the seller's Appwrite user id in seller_id, while
  // local/demo orders use the storefront id — match either so real orders keep
  // appearing on the dashboard after a reload.
  const sellerIds = new Set([seller.id, seller.userId].filter(Boolean));
  const sellerOrders = orders.filter((order) => sellerIds.has(order.sellerId));
  // Revenue ignores cancelled orders; every figure below comes from real orders
  // and listings instead of fixed demo numbers.
  const revenue = sellerOrders
    .filter((order) => order.status !== 'cancelled')
    .reduce((total, order) => total + order.total, 0);
  const awaitingAction = sellerOrders.filter(
    (order) => order.status !== 'cancelled' && order.status !== 'completed',
  ).length;
  const unitsSold = listings.reduce((total, product) => total + product.sold, 0);
  // Group orders per buyer once, so a buyer with two orders counts once in
  // the repeat rate (counting orders instead could exceed 100%).
  const ordersPerBuyer = new Map<string, number>();
  for (const order of sellerOrders) {
    const buyerKey = order.buyerId ?? order.buyerName;
    ordersPerBuyer.set(buyerKey, (ordersPerBuyer.get(buyerKey) ?? 0) + 1);
  }
  const uniqueBuyers = ordersPerBuyer.size;
  const repeatBuyers = [...ordersPerBuyer.values()].filter((count) => count > 1).length;
  const repeatBuyerRate = uniqueBuyers > 0 ? Math.round((repeatBuyers / uniqueBuyers) * 100) : 0;

  // Top 3 products by units sold (from listings)
  const topProducts = [...listings]
    .sort((a, b) => b.sold - a.sold)
    .slice(0, 3)
    .map((product) => ({ product, units: product.sold }));

  const handleStatusUpdate = (order: Order, newStatus: OrderStatus) => {
    updateOrderStatus(order.id, newStatus, order.buyerId, order.buyerName);
    showToast(`Order ${order.code} → ${statusLabel[newStatus]}`, 'success');
  };

  // Order status distribution — keep every status distinct so cancelled
  // orders are not reported as completed.
  const statusCounts = sellerOrders.reduce((acc, order) => {
    acc[order.status] = (acc[order.status] ?? 0) + 1;
    return acc;
  }, {} as Record<string, number>);

  const quickActions: QuickAction[] = [
    { label: 'Add product', icon: 'plus', tint: 'ocean', to: '/seller/product/new' },
    { label: 'Orders', icon: 'package', tint: 'orange', to: '/seller/orders' },
    { label: 'My store', icon: 'store', tint: 'green', to: `/store/${seller.id}` },
  ];

  return (
    <Page
      header={
        <AppHeader
          title="Seller dashboard"
          subtitle={seller.storeName}
          actions={
            <button
              type="button"
              className="icon-btn"
              aria-label="Add product"
              onClick={() => navigate('/seller/product/new')}
            >
              <Icon name="plus" size={21} />
            </button>
          }
        />
      }
    >
      <div className="stack">
        <div className="stat-grid">
          <Stat label="Revenue" value={formatPeso(revenue)} delta={`${sellerOrders.length} orders`} navy />
          <Stat label="Orders" value={sellerOrders.length} delta={`${awaitingAction} awaiting action`} />
          <Stat
            label="Active listings"
            value={listings.filter((item) => item.status === 'active').length}
            delta={`${listings.length} total`}
          />
          <Stat label="Units sold" value={formatCount(unitsSold)} delta="from listings" />
          <Stat label="Unique buyers" value={formatCount(uniqueBuyers)} delta={`${repeatBuyerRate}% repeat`} />
        </div>

        {/* Top products section */}
        <section className="section" style={{ marginTop: 16 }}>
          <SectionHeader title="Top products" action="By units sold" />
          {topProducts.length === 0 ? (
            <Card>
              <EmptyState icon="package" title="No products listed yet" />
            </Card>
          ) : (
            <Card flush>
              {topProducts.map((item) => (
                <div
                  key={item.product.id}
                  className="top-product-item"
                  style={{ display: 'flex', gap: 12, alignItems: 'center', marginBottom: 10 }}
                >
                  <div className="top-product__media" style={{ width: 48, height: 48, flexShrink: 0 }}>
                    <img
                      src={item.product.photos[0]}
                      alt={item.product.title}
                      style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 8 }}
                    />
                  </div>
                  <div className="top-product__body" style={{ flex: 1, minWidth: 0 }}>
                    <p
                      className="top-product__title"
                      style={{
                        fontSize: 13,
                        marginBottom: 4,
                        display: 'block',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                      }}
                    >
                      {item.product.title}
                    </p>
                    <p
                      className="tiny"
                      style={{ color: 'var(--muted)' }}
                    >
                      {item.units} sold · {formatPeso(item.product.price)}/unit
                    </p>
                  </div>
                  <div className="top-product__badge" style={{ flexShrink: 0, minWidth: 36 }}>
                    <Badge tone="green">{item.units} units</Badge>
                  </div>
                </div>
              ))}
            </Card>
          )}
        </section>

        {/* Order status distribution */}
        <section className="section" style={{ marginTop: 16 }}>
          <SectionHeader title="Order status" action="Recent orders" />
          <Card flush>
            {Object.entries(statusCounts).length > 0 ? (
              <div className="stack stack--xs" style={{ gap: 8, padding: 12 }}>
                {Object.entries(statusCounts).map(([status, count]) => (
                  <div key={status} className="row" style={{ gap: 6, alignItems: 'flex-start' }}>
                    <Badge tone={statusTone[status]}>{statusLabel[status]} {count}</Badge>
                    <span className="muted" style={{ flex: 1 }}>
                      {count} of {sellerOrders.length} orders
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="tiny" style={{ color: 'var(--muted)' }}>
                No orders yet — status distribution will appear here.
              </p>
            )}
          </Card>
        </section>

        <div className="grid-3">
          {quickActions.map((action) => (
            <button
              key={action.label}
              type="button"
              className="quick-action"
              onClick={() => navigate(action.to)}
            >
              <span className={`quick-action__icon quick-action__icon--${action.tint}`}>
                <Icon name={action.icon} size={18} />
              </span>
              {action.label}
            </button>
          ))}
        </div>

        <section className="section">
          <SectionHeader
            title="My listings"
            action="Add new"
            onAction={() => navigate('/seller/product/new')}
          />
          {listings.length === 0 ? (
            <Card>
              <EmptyState
                icon="package"
                title="No listings yet"
                body="Add your first product so buyers can find you on the island."
                action={{ label: 'Add product', onClick: () => navigate('/seller/product/new') }}
              />
            </Card>
          ) : (
            <Card flush>
              {listings.map((product) => (
                <button
                  key={product.id}
                  type="button"
                  className="line-item"
                  style={{ width: '100%', textAlign: 'left', background: 'none', border: 0, padding: '12px 14px' }}
                  onClick={() => navigate(`/seller/product/${product.id}`)}
                >
                  <span className="line-item__media">
                    <img src={product.photos[0]} alt="" />
                  </span>
                  <span className="line-item__body">
                    <span className="line-item__title" style={{ display: 'block' }}>
                      {product.title}
                    </span>
                    <span className="tiny">
                      {formatPeso(product.price)} · {product.stock} in stock · {product.sold} sold
                    </span>
                    <span style={{ display: 'block', marginTop: 4 }}>
                      <Badge
                        tone={
                          product.status === 'active' ? 'green' : product.status === 'pending' ? 'warning' : 'grey'
                        }
                      >
                        {product.status}
                      </Badge>
                    </span>
                  </span>
                  <Icon name="chevronRight" size={17} />
                </button>
              ))}
            </Card>
          )}
        </section>

        <section className="section">
          <SectionHeader title="Recent orders" action="All orders" onAction={() => navigate('/seller/orders')} />
          {sellerOrders.length === 0 ? (
            <Card>
              <EmptyState icon="package" title="No orders yet" body="New orders will appear here." />
            </Card>
          ) : (
            <div className="stack stack--sm">
              {sellerOrders.slice(0, 3).map((order) => (
                <Card key={order.id}>
                  <div className="row row--between">
                    <div>
                      <p className="h3">{order.code}</p>
                      <p className="tiny">
                        {order.buyerName} · {formatDate(order.createdAt)}
                      </p>
                    </div>
                    <Badge tone={statusTone[order.status]}>{statusLabel[order.status]}</Badge>
                  </div>
                  <div className="row row--between" style={{ marginTop: 10 }}>
                    <span className="tiny">
                      {order.items.length} item{order.items.length > 1 ? 's' : ''}
                    </span>
                    <span className="money">{formatPeso(order.total)}</span>
                  </div>
                  <div className="row" style={{ gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
                    {(NEXT_STATUSES[order.status] ?? [])
                      .filter((next) => next !== 'cancelled')
                      .map((next) => (
                        <Button
                          key={next}
                          variant="ocean"
                          size="sm"
                          onClick={() => handleStatusUpdate(order, next)}
                        >
                          Mark {statusLabel[next]}
                        </Button>
                      ))}
                    <Button variant="ghost" size="sm" onClick={() => navigate('/seller/orders')}>
                      Manage order
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>

        <Notice icon="database">
          Revenue, orders and units sold are read live from your storefront's orders and listings.
        </Notice>
      </div>
    </Page>
  );
}
