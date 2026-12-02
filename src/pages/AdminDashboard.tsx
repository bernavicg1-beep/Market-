import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppHeader, Page } from '../components/AppShell';
import { Avatar, Badge, Button, Card, EmptyState, Notice, SectionHeader, Stat } from '../components/ui';
import { Icon } from '../components/Icon';
import { formatPeso, statusLabel, statusTone } from '../lib/format';
import { useApp } from '../state/AppContext';
import { fetchAccounts } from '../appwrite/users';
import type { AccountRow } from '../appwrite/users';
import { getAllReviews, deleteReview } from '../appwrite/reviews';

import type { Review } from '../types';

export function AdminDashboard() {
  const navigate = useNavigate();
  const { user, products, orders, sellers, updateProduct, updateSellerStatus, showToast, updateOrderStatus, cancelOrder } = useApp();
  const isAdmin = user?.role === 'admin';
  const [accounts, setAccounts] = useState<AccountRow[] | null>(null);
  const [accountsError, setAccountsError] = useState<string | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewError, setReviewError] = useState<string | null>(null);

  // Real accounts, read from the users profile collection.
  useEffect(() => {
    if (!isAdmin) return;
    let active = true;

    void (async () => {
      const rows = await fetchAccounts();
      if (!active) return;
      if (rows) setAccounts(rows);
      else setAccountsError('Could not load accounts from Appwrite.');
    })();

    void (async () => {
      try {
        const allReviews = await getAllReviews(100);
        if (active) setReviews(allReviews);
      } catch {
        setReviewError('Could not load reviews from Appwrite.');
      }
    })();

    return () => {
      active = false;
    };
  }, [isAdmin]);

  if (!isAdmin) {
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

  // Collect products flagged for review
  const pending = products.filter((product) => product.status === 'pending');
  const flagged = products.filter((product) => product.flagged);
  const gmv = orders.reduce((total, order) => total + order.total, 0);
  const completedCount = orders.filter((o) => o.status === 'completed').length;
  const cancelledCount = orders.filter((o) => o.status === 'cancelled').length;
  const avgOrderValue = orders.length > 0 ? gmv / orders.length : 0;

  // Top sellers by revenue
  const sellerRevenue = orders.reduce((acc, order) => {
    acc[order.sellerId] = (acc[order.sellerId] ?? 0) + order.total;
    return acc;
  }, {} as Record<string, number>);
  const topSellers = Object.entries(sellerRevenue)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 5);

  // Top products by quantity sold
  const productSales = orders.reduce((acc, order) => {
    for (const item of order.items) {
      if (!acc[item.productId]) acc[item.productId] = { title: item.title, qty: 0, revenue: 0 };
      acc[item.productId].qty += item.quantity;
      acc[item.productId].revenue += item.price * item.quantity;
    }
    return acc;
  }, {} as Record<string, { title: string; qty: number; revenue: number }>);
  const topProducts = Object.values(productSales).sort((a, b) => b.qty - a.qty).slice(0, 5);

  return (
    <Page header={<AppHeader title="Admin dashboard" subtitle="Moderation and marketplace health" back />}>
      <div className="stack">
        <div className="stat-grid">
          <Stat label="Gross sales" value={formatPeso(gmv)} delta={`${orders.length} orders`} navy />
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
          <SectionHeader title="All orders" action="View all" onAction={() => navigate('/orders')} />
          {orders.length === 0 ? (
            <Card>
              <EmptyState icon="package" title="No orders yet" body="Orders from all sellers will appear here." />
            </Card>
          ) : (
            <div className="stack stack--sm">
              {orders.slice(0, 5).map((order) => (
                <Card key={order.id}>
                  <div className="row row--between" style={{ gap: 8 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p className="h3" style={{ fontSize: 14 }}>{order.code}</p>
                      <p className="tiny">
                        {order.buyerName} · {formatPeso(order.total)} · {order.items.length} item{order.items.length > 1 ? 's' : ''}
                      </p>
                    </div>
                    <Badge tone={statusTone[order.status]}>{statusLabel[order.status]}</Badge>
                  </div>
                  {order.status !== 'cancelled' && order.status !== 'completed' && (
                    <div className="row" style={{ gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                      {order.status === 'pending_payment' && (
                        <Button
                          variant="ocean"
                          size="sm"
                          onClick={() => {
                            updateOrderStatus(order.id, 'paid', order.buyerId, order.buyerName);
                            showToast('Marked as paid', 'success');
                          }}
                        >
                          Mark paid
                        </Button>
                      )}
                      {order.status === 'paid' && (
                        <Button
                          variant="ocean"
                          size="sm"
                          onClick={() => {
                            updateOrderStatus(order.id, 'preparing', order.buyerId, order.buyerName);
                            showToast('Marked as preparing', 'success');
                          }}
                        >
                          Start preparing
                        </Button>
                      )}
                      {order.status === 'preparing' && (
                        <Button
                          variant="accent"
                          size="sm"
                          onClick={() => {
                            updateOrderStatus(order.id, 'ready_for_pickup', order.buyerId, order.buyerName);
                            showToast('Marked ready for pickup', 'success');
                          }}
                        >
                          Mark ready
                        </Button>
                      )}
                      {order.status === 'ready_for_pickup' && (
                        <Button
                          variant="primary"
                          size="sm"
                          onClick={() => {
                            updateOrderStatus(order.id, 'shipped', order.buyerId, order.buyerName);
                            showToast('Marked as shipped', 'success');
                          }}
                        >
                          Mark shipped
                        </Button>
                      )}
                      {order.status === 'shipped' && (
                        <Button
                          variant="green"
                          size="sm"
                          onClick={() => {
                            updateOrderStatus(order.id, 'completed', order.buyerId, order.buyerName);
                            showToast('Marked as completed', 'success');
                          }}
                        >
                          Mark completed
                        </Button>
                      )}
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => {
                          cancelOrder(order.id, 'other', 'Cancelled by admin');
                          showToast('Order cancelled', 'success');
                        }}
                      >
                        Cancel
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => navigate(`/order/${order.id}`)}
                      >
                        View
                      </Button>
                    </div>
                  )}
                </Card>
              ))}
            </div>
          )}
        </section>

        <section className="section">
          <SectionHeader title="Analytics" action="View more" onAction={() => showToast('Analytics dashboard coming soon')} />
          <div className="stat-grid" style={{ marginTop: 8 }}>
            <Stat label="Completed" value={completedCount} delta="orders" />
            <Stat label="Cancelled" value={cancelledCount} delta="orders" />
            <Stat label="Avg order value" value={formatPeso(avgOrderValue)} delta="per order" />
            <Stat label="GMV" value={formatPeso(gmv)} delta="gross" navy />
          </div>
          {topSellers.length > 0 && (
            <Card className="card--tint">
              <p className="h3" style={{ fontSize: 14, marginBottom: 8 }}>Top sellers by revenue</p>
              <div className="stack stack--sm">
                {topSellers.map(([id, revenue], index) => (
                  <div key={id} className="row row--between">
                    <span className="tiny">{index + 1}. {sellers.find((s) => s.id === id)?.storeName ?? id}</span>
                    <span className="tiny money">{formatPeso(revenue)}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}
          {topProducts.length > 0 && (
            <Card>
              <p className="h3" style={{ fontSize: 14, marginBottom: 8 }}>Top products by units sold</p>
              <div className="stack stack--sm">
                {topProducts.map((p, index) => (
                  <div key={p.title} className="row row--between">
                    <span className="tiny">{index + 1}. {p.title} ({p.qty} units)</span>
                    <span className="tiny money">{formatPeso(p.revenue)}</span>
                  </div>
                ))}
              </div>
            </Card>
          )}
        </section>

        <section className="section">
          <SectionHeader title="Accounts" action={`${accounts?.length ?? 0} total`} />
          <Card flush>
            {accountsError ? (
              <p className="tiny" style={{ padding: 14 }}>
                {accountsError}
              </p>
            ) : accounts === null ? (
              <p className="tiny" style={{ padding: 14 }}>
                Reading accounts…
              </p>
            ) : accounts.length === 0 ? (
              <p className="tiny" style={{ padding: 14 }}>
                No accounts yet.
              </p>
            ) : (
              accounts.map((account) => (
                <div key={account.id} className="menu-item" style={{ cursor: 'default' }}>
                  <Avatar name={account.name} />
                  <span className="menu-item__label">
                    {account.name}
                    <span className="menu-item__hint" style={{ display: 'block' }}>
                      {account.email}
                      {account.joinedAt ? ` · joined ${account.joinedAt}` : ''}
                    </span>
                  </span>
                  <Badge
                    tone={account.role === 'seller' ? 'orange' : account.role === 'admin' ? 'navy' : 'ocean'}
                  >
                    {account.role}
                  </Badge>
                </div>
              ))
            )}
          </Card>
        </section>

        <section className="section">
          <SectionHeader title="Review moderation" action={`${reviews.length} total`} />
          <Card flush>
            {reviewError ? (
              <p className="tiny" style={{ padding: 14 }}>
                {reviewError}
              </p>
            ) : reviews.length === 0 ? (
              <p className="tiny" style={{ padding: 14 }}>
                No reviews yet.
              </p>
            ) : (
              reviews.slice(0, 20).map((review) => (
                <div key={review.id} className="menu-item" style={{ cursor: 'default', alignItems: 'flex-start' }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p className="h3" style={{ fontSize: 13 }}>
                      ⭐ {review.rating} · {review.userName}
                    </p>
                    <p className="tiny" style={{ display: 'block', marginTop: 2 }}>
                      {review.title || '(no title)'}
                    </p>
                    <p className="tiny" style={{ display: 'block', marginTop: 2 }}>
                      {review.body?.slice(0, 80) || '(no body)'}
                    </p>
                    <p className="tiny" style={{ display: 'block', marginTop: 2, color: 'var(--muted)' }}>
                      Product: {products.find((p) => p.id === review.productId)?.title ?? review.productId} · {review.createdAt.slice(0, 10)}
                    </p>
                  </div>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => {
                      void (async () => {
                        const ok = await deleteReview(review.id);
                        if (ok) {
                          setReviews((prev) => prev.filter((r) => r.id !== review.id));
                          showToast('Review deleted', 'success');
                        } else {
                          showToast('Failed to delete review');
                        }
                      })();
                    }}
                  >
                    <Icon name="trash" size={14} />
                    Delete
                  </Button>
                </div>
              ))
            )}
          </Card>
        </section>

        <section className="section">
          <SectionHeader title="Seller management" action={`${sellers.length} total`} />
          {sellers.length === 0 ? (
            <Card>
              <EmptyState icon="store" title="No sellers yet" body="Seller storefronts will appear here." />
            </Card>
          ) : (
            <div className="stack stack--sm">
              {sellers.slice(0, 20).map((seller) => (
                <Card key={seller.id}>
                  <div className="row row--between" style={{ gap: 8 }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p className="h3" style={{ fontSize: 14 }}>{seller.storeName}</p>
                      <p className="tiny">
                        {seller.location} · ⭐ {seller.rating} ({seller.reviewCount})
                      </p>
                    </div>
                    <div className="row" style={{ gap: 6 }}>
                      <Badge tone={seller.status === 'active' ? 'green' : seller.status === 'suspended' ? 'danger' : 'orange'}>
                        {seller.status === 'active' ? 'Active' : seller.status === 'suspended' ? 'Suspended' : 'Pending'}
                      </Badge>
                      <Button
                        variant={seller.status === 'active' ? 'ghost' : 'green'}
                        size="sm"
                        onClick={() => {
                          void (async () => {
                            const newStatus = seller.status === 'active' ? 'suspended' : 'active';
                            const updated = await updateSellerStatus(seller.id, newStatus);
                            if (updated) {
                              showToast(newStatus === 'active' ? 'Seller activated' : 'Seller suspended', 'success');
                            } else {
                              showToast('Failed to update seller');
                            }
                          })();
                        }}
                      >
                        {seller.status === 'active' ? 'Suspend' : 'Activate'}
                      </Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          )}
        </section>

        {flagged.length > 0 && (
          <section className="section">
            <SectionHeader title="Flagged products" action={`${flagged.length} flagged`} />
            <div className="stack stack--sm">
              {flagged.map((product) => (
                <Card key={product.id}>
                  <div className="row" style={{ gap: 10 }}>
                    <div className="line-item__media" style={{ width: 52, height: 52 }}>
                      <img src={product.photos[0]} alt="" />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p className="h3">{product.title}</p>
                      <p className="tiny">
                        {formatPeso(product.price)} · {product.location} · {product.barangay || 'no barangay'}
                      </p>
                    </div>
                    <Badge tone="danger">Flagged</Badge>
                  </div>
                  <div className="row" style={{ gap: 8, marginTop: 10 }}>
                    <Button
                      variant="green"
                      size="sm"
                      onClick={() => {
                        updateProduct(product.id, { flagged: false });
                        showToast(`${product.title} unflagged`, 'success');
                      }}
                    >
                      <Icon name="check" size={15} />
                      Unflag
                    </Button>
                    <Button
                      variant="danger"
                      size="sm"
                      onClick={() => {
                        updateProduct(product.id, { status: 'archived' });
                        showToast(`${product.title} archived`, 'success');
                      }}
                    >
                      <Icon name="x" size={15} />
                      Archive
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => navigate(`/product/${product.id}`)}>
                      View
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          </section>
        )}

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
          Moderation actions are saved to Appwrite. Orders and totals above are the live records for this
          marketplace.
        </Notice>
      </div>
    </Page>
  );
}
