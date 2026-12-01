import { useNavigate } from 'react-router-dom';
import { AppHeader, Page } from '../components/AppShell';
import { Badge, Button, Card, EmptyState, Notice, SectionHeader, Stat } from '../components/ui';
import { Icon } from '../components/Icon';
import type { IconName } from '../components/Icon';
import { formatDate, formatPeso, statusLabel, statusTone } from '../lib/format';
import { useApp } from '../state/AppContext';

const QUICK_ACTIONS: Array<{
  label: string;
  icon: IconName;
  tint: 'ocean' | 'orange' | 'green' | 'navy';
  to: string;
}> = [
  { label: 'Add product', icon: 'plus', tint: 'ocean', to: '/seller/product/new' },
  { label: 'Orders', icon: 'package', tint: 'orange', to: '/seller/orders' },
  { label: 'My store', icon: 'store', tint: 'green', to: '/store/sel_nene' },
  { label: 'Storage', icon: 'cloud', tint: 'navy', to: '/admin/storage' },
  { label: 'Orders', icon: 'package', tint: 'orange', to: '/seller/orders' },
];

export function SellerDashboard() {
  const navigate = useNavigate();
  const { user, seller, updateProfile, products, orders, showToast } = useApp();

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
  const sellerOrders = orders.filter((order) => order.sellerId === seller.id);
  const revenue = sellerOrders.reduce((total, order) => total + order.total, 0);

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
          <Stat label="Revenue" value={formatPeso(revenue)} delta="+12% this week" navy />
          <Stat label="Orders" value={sellerOrders.length} delta="2 awaiting action" />
          <Stat label="Active listings" value={listings.filter((item) => item.status === 'active').length} />
          <Stat label="Store views" value="4,820" delta="+8% this week" />
        </div>

        <div className="grid-3">
          {QUICK_ACTIONS.slice(0, 3).map((action) => (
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
                  <div className="row" style={{ gap: 8, marginTop: 10 }}>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => showToast('Seller order actions arrive in Part 8')}
                    >
                      Update status
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => navigate('/chats')}>
                      Message buyer
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>

        <Notice icon="database">
          Dashboard numbers come from demo order data. Appwrite queries and real seller statistics land in
          Parts 3 and 6.
        </Notice>
      </div>
    </Page>
  );
}
