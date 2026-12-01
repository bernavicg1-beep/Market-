import { useNavigate } from 'react-router-dom';
import { AppHeader, Page } from '../components/AppShell';
import { Avatar, Badge, Button, Card, EmptyState, Notice, SectionHeader, Stat } from '../components/ui';
import { Icon } from '../components/Icon';
import { formatPeso } from '../lib/format';
import { useApp } from '../state/AppContext';

export function AdminDashboard() {
  const navigate = useNavigate();
  const { user, products, orders, sellers, updateProduct, showToast } = useApp();

  if (!user || user.role !== 'admin') {
    return (
      <Page header={<AppHeader title="Admin" back />}>
        <EmptyState
          icon="shield"
          title="Admin access required"
          body="Sign in with an admin account to moderate listings and monitor storage."
          action={{ label: 'Back to profile', onClick: () => navigate('/profile') }}
        />
      </Page>
    );
  }

  const pending = products.filter((product) => product.status === 'pending');
  const gmv = orders.reduce((total, order) => total + order.total, 0);

  return (
    <Page header={<AppHeader title="Admin dashboard" subtitle="Moderation and marketplace health" back />}>
      <div className="stack">
        <div className="stat-grid">
          <Stat label="Gross sales" value={formatPeso(gmv)} delta="demo orders" navy />
          <Stat label="Pending review" value={pending.length} delta="needs action" />
          <Stat label="Sellers" value={sellers.length} />
          <Stat label="Products" value={products.length} />
        </div>

        <section className="section">
          <SectionHeader title="Listings awaiting approval" />
          {pending.length === 0 ? (
            <Card>
              <EmptyState icon="checkCircle" title="Queue is clear" body="Every listing has been reviewed." />
            </Card>
          ) : (
            <div className="stack stack--sm">
              {pending.map((product) => (
                <Card key={product.id}>
                  <div className="row" style={{ gap: 10 }}>
                    <div className="line-item__media" style={{ width: 52, height: 52 }}>
                      <img src={product.photos[0]} alt="" />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p className="h3">{product.title}</p>
                      <p className="tiny">
                        {formatPeso(product.price)} · {product.location}
                      </p>
                    </div>
                    <Badge tone="warning">Pending</Badge>
                  </div>
                  <div className="row" style={{ gap: 8, marginTop: 10 }}>
                    <Button
                      variant="green"
                      size="sm"
                      onClick={() => {
                        updateProduct(product.id, { status: 'active' });
                        showToast(`${product.title} approved`, 'success');
                      }}
                    >
                      <Icon name="check" size={15} />
                      Approve
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => {
                        updateProduct(product.id, { status: 'archived' });
                        showToast(`${product.title} rejected`);
                      }}
                    >
                      <Icon name="x" size={15} />
                      Reject
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => navigate(`/product/${product.id}`)}>
                      View
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>

        <section className="section">
          <SectionHeader title="Accounts" action="All users" onAction={() => showToast('User management arrives in Part 12')} />
          <Card flush>
            {['buyer', 'seller', 'admin'].map((roleKey) => {
              const account =
                roleKey === 'buyer'
                  ? { name: 'Maria Santos', role: 'buyer', email: 'maria@camiguinmarket.ph' }
                  : roleKey === 'seller'
                    ? { name: 'Nene Pahak', role: 'seller', email: 'nene@camiguinmarket.ph' }
                    : { name: 'COM Admin', role: 'admin', email: 'admin@camiguinmarket.ph' };
              return (
                <div key={roleKey} className="menu-item" style={{ cursor: 'default' }}>
                  <Avatar name={account.name} />
                  <span className="menu-item__label">
                    {account.name}
                    <span className="menu-item__hint" style={{ display: 'block' }}>{account.email}</span>
                  </span>
                  <Badge tone={account.role === 'seller' ? 'orange' : account.role === 'admin' ? 'navy' : 'ocean'}>
                    {account.role}
                  </Badge>
                </div>
              );
            })}
          </Card>
        </section>

        <section className="section">
          <SectionHeader title="Operations" />
          <div className="menu-list">
            <button type="button" className="menu-item" onClick={() => navigate('/admin/storage')}>
              <span className="menu-item__icon">
                <Icon name="cloud" size={17} />
              </span>
              <span className="menu-item__label">
                Storage monitor
                <span className="menu-item__hint" style={{ display: 'block' }}>
                  Cloudinary and R2 usage
                </span>
              </span>
              <Icon name="chevronRight" size={17} />
            </button>
            <button
              type="button"
              className="menu-item"
              onClick={() => showToast('Old-data cleanup runs in Part 13')}
            >
              <span className="menu-item__icon">
                <Icon name="trash" size={17} />
              </span>
              <span className="menu-item__label">
                Safe cleanup
                <span className="menu-item__hint" style={{ display: 'block' }}>
                  Archive orphaned photos
                </span>
              </span>
              <Icon name="chevronRight" size={17} />
            </button>
          </div>
        </section>

        <Notice icon="shield">
          Moderation here updates local demo data. Appwrite role permissions and audit logs arrive in
          Parts 12–14.
        </Notice>
      </div>
    </Page>
  );
}
