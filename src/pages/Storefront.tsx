import { useNavigate, useParams } from 'react-router-dom';
import { AppHeader, HeaderActions, Page } from '../components/AppShell';
import { ProductCard } from '../components/ProductCard';
import { Badge, Button, Card, EmptyState, Notice } from '../components/ui';
import { Icon } from '../components/Icon';
import { useApp } from '../state/AppContext';

export function Storefront() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { getSeller, products, threads, showToast } = useApp();

  const seller = id ? getSeller(id) : undefined;

  if (!seller) {
    return (
      <Page header={<AppHeader title="Store" back />}>
        <EmptyState
          icon="store"
          title="Store not found"
          body="This store may have been closed or the link is out of date."
          action={{ label: 'Back home', onClick: () => navigate('/home') }}
        />
      </Page>
    );
  }

  const listings = products.filter((product) => product.sellerId === seller.id && product.status === 'active');
  const thread = threads.find((item) => item.sellerId === seller.id);

  return (
    <Page
      header={
        <AppHeader
          title={seller.storeName}
          subtitle={seller.location}
          back
          actions={<HeaderActions showBell={false} />}
        />
      }
    >
      <div className="stack">
        <div className="store-banner" style={{ marginTop: -18 }}>
          <img src="/images/hero-camiguin.jpg" alt="" />
        </div>

        <div className="store-head">
          <span className="avatar">{seller.storeName.slice(0, 2).toUpperCase()}</span>
          <div style={{ flex: 1, paddingBottom: 4 }}>
            <p className="h2">{seller.storeName}</p>
            <p className="tiny">
              ⭐ {seller.rating} ({seller.reviewCount} reviews) · Joined {seller.joinedAt.slice(0, 4)}
            </p>
          </div>
          {seller.verified ? <Badge tone="green">Verified</Badge> : <Badge tone="grey">New seller</Badge>}
        </div>

        <p className="muted">{seller.description}</p>

        <div className="grid-3">
          <div className="fact">
            <p className="fact__value">{listings.length}</p>
            <p className="fact__label">Listings</p>
          </div>
          <div className="fact">
            <p className="fact__value">{seller.rating.toFixed(1)}</p>
            <p className="fact__label">Rating</p>
          </div>
          <div className="fact">
            <p className="fact__value">{seller.responseTime.replace('Replies in ', '')}</p>
            <p className="fact__label">Reply time</p>
          </div>
        </div>

        <div className="row" style={{ gap: 10 }}>
          <Button
            variant="primary"
            block
            onClick={() => navigate(thread ? `/chat/${thread.id}` : '/chats')}
          >
            <Icon name="chat" size={18} />
            Message seller
          </Button>
          <Button
            variant="outline"
            onClick={() => showToast('Following stores arrives with Appwrite profiles (Part 4)')}
          >
            <Icon name="heart" size={18} />
            Follow
          </Button>
        </div>

        <Notice icon="mapPin">
          Pickup pin: {seller.location}. The seller sets an exact OpenStreetMap pin in Part 10.
        </Notice>

        <section className="section">
          <div className="section__head">
            <h2 className="section__title">Products</h2>
            <span className="tiny">{listings.length} items</span>
          </div>
          {listings.length === 0 ? (
            <Card>
              <EmptyState
                icon="package"
                title="No active listings"
                body="This seller has no approved products right now."
              />
            </Card>
          ) : (
            <div className="grid-2">
              {listings.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </section>
      </div>
    </Page>
  );
}
