import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppHeader, HeaderActions, Page } from '../components/AppShell';
import { ProductCard } from '../components/ProductCard';
import { Button, DemoNotice, EmptyState, SectionHeader } from '../components/ui';
import { Icon } from '../components/Icon';
import { HOME_PROMO } from '../data/mock';
import { useApp } from '../state/AppContext';
import { CAMIGUIN_BARANGAYS, CAMIGUIN_MUNICIPALITIES } from '../lib/barangays';

export function Home() {
  const navigate = useNavigate();
  const { user, products, categories, sellers, cartCount, subtotal } = useApp();
  const [barangay, setBarangay] = useState('');

  const filteredProducts = useMemo(() => {
    if (!barangay) return products;
    return products.filter((product) => product.barangay === barangay);
  }, [products, barangay]);

  const fresh = useMemo(
    () => [...filteredProducts].filter((product) => product.status === 'active').slice(0, 6),
    [filteredProducts],
  );
  const popular = useMemo(
    () =>
      [...filteredProducts]
        .filter((product) => product.status === 'active')
        .sort((a, b) => b.sold - a.sold)
        .slice(0, 4),
    [filteredProducts],
  );
  const topSeller = sellers[0];

  return (
    <Page
      header={
        <AppHeader
          title="Camiguin Market"
          subtitle={user ? `Kumusta, ${user.name.split(' ')[0]}!` : 'Shop Local. Support Camiguin.'}
          actions={<HeaderActions />}
        />
      }
    >
      <div className="stack">
        <div className="home-head">
          <span className="brand-mark" style={{ width: 42, height: 42, borderRadius: 13, fontSize: 14 }}>
            COM
          </span>
          <div className="home-head__loc">
            <span className="home-head__loc-label">Deliver to</span>
            <button
              type="button"
              className="home-head__loc-value"
              style={{ background: 'none', border: 0, padding: 0 }}
              onClick={() => navigate('/profile')}
            >
              <Icon name="mapPin" size={14} />
              {user?.location ?? 'Mambajao, Camiguin'}
              <Icon name="chevronRight" size={13} />
            </button>
          </div>
          <span className="spacer" />
          <button
            type="button"
            className="icon-btn"
            aria-label="Open cart"
            onClick={() => navigate('/cart')}
          >
            <Icon name="cart" size={21} />
            {cartCount > 0 ? <span className="icon-btn__badge">{cartCount}</span> : null}
          </button>
        </div>

        <button
          type="button"
          className="searchbar"
          style={{ textAlign: 'left' }}
          onClick={() => navigate('/search')}
        >
          <Icon name="search" size={19} />
          <span style={{ flex: 1, fontSize: 13.5, color: 'var(--muted-2)' }}>
            Search lanzones, pastel, tablea…
          </span>
          <span className="searchbar__filter">
            <Icon name="sliders" size={15} />
          </span>
        </button>

        {/* Barangay quick-filter */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Icon name="mapPin" size={14} />
          <select
            className="select"
            value={barangay}
            onChange={(event) => setBarangay(event.target.value)}
            style={{ flex: 1, minHeight: 32, padding: '4px 32px 4px 10px', fontSize: 12 }}
            aria-label="Filter by area"
          >
            <option value="">All Camiguin</option>
            {CAMIGUIN_MUNICIPALITIES.map((muni) => (
              <optgroup key={muni} label={muni}>
                {CAMIGUIN_BARANGAYS[muni].map((brgy) => (
                  <option key={`${muni}-${brgy}`} value={brgy}>
                    {brgy}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>

        <div className="scroll-x">
          {categories.map((category) => (
            <button
              key={category.id}
              type="button"
              className="chip"
              onClick={() => navigate(`/search?cat=${category.id}`)}
            >
              <span aria-hidden="true">{category.emoji}</span>
              {category.name}
            </button>
          ))}
        </div>

        <section className="promo">
          <p className="promo__kicker">Island deal</p>
          <h2 className="promo__title">{HOME_PROMO.title}</h2>
          <p className="promo__body">{HOME_PROMO.body}</p>
          <Button
            variant="accent"
            size="sm"
            onClick={() => navigate(`/search?cat=${HOME_PROMO.categoryId}`)}
          >
            {HOME_PROMO.cta}
            <Icon name="arrowRight" size={15} />
          </Button>
        </section>

        {cartCount > 0 ? (
          <button
            type="button"
            className="card"
            style={{ display: 'flex', alignItems: 'center', gap: 10, textAlign: 'left', width: '100%' }}
            onClick={() => navigate('/cart')}
          >
            <span className="quick-action__icon">
              <Icon name="cart" size={18} />
            </span>
            <span style={{ flex: 1 }}>
              <span className="h3" style={{ display: 'block' }}>
                {cartCount} item{cartCount > 1 ? 's' : ''} in your cart
              </span>
              <span className="tiny">Subtotal ₱{subtotal.toLocaleString()} · tap to review</span>
            </span>
            <Icon name="chevronRight" size={18} />
          </button>
        ) : null}

        <section className="section">
          <SectionHeader title="Fresh from the island" action="See all" onAction={() => navigate('/search')} />
          {fresh.length === 0 ? (
            <EmptyState
              icon="store"
              title="No listings yet"
              body="Seller listings will appear here as soon as they are approved."
              action={{ label: 'Browse categories', onClick: () => navigate('/categories') }}
            />
          ) : (
            <div className="scroll-x">
              {fresh.map((product) => (
                <ProductCard key={product.id} product={product} variant="rail" />
              ))}
            </div>
          )}
        </section>

        <section className="section">
          <SectionHeader title="Popular this week" action="Browse" onAction={() => navigate('/search')} />
          <div className="grid-2">
            {popular.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>

        {topSeller ? (
          <section className="section">
            <SectionHeader title="Seller spotlight" />
            <button
              type="button"
              className="card"
              style={{ textAlign: 'left', width: '100%' }}
              onClick={() => navigate(`/store/${topSeller.id}`)}
            >
              <div className="seller-row">
                <span className="avatar avatar--lg">{topSeller.storeName.slice(0, 2).toUpperCase()}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p className="h3">{topSeller.storeName}</p>
                  <p className="tiny">
                    {topSeller.location} · ⭐ {topSeller.rating} ({topSeller.reviewCount})
                  </p>
                  <p className="tiny">{topSeller.responseTime}</p>
                </div>
                <Icon name="chevronRight" size={18} />
              </div>
              <p className="muted" style={{ marginTop: 10 }}>
                {topSeller.description}
              </p>
            </button>
          </section>
        ) : null}

        <div className="grid-3">
          <button type="button" className="quick-action" onClick={() => navigate('/orders')}>
            <span className="quick-action__icon">
              <Icon name="package" size={18} />
            </span>
            My orders
          </button>
          <button type="button" className="quick-action" onClick={() => navigate('/chats')}>
            <span className="quick-action__icon quick-action__icon--orange">
              <Icon name="chat" size={18} />
            </span>
            Messages
          </button>
          <button type="button" className="quick-action" onClick={() => navigate('/seller')}>
            <span className="quick-action__icon quick-action__icon--green">
              <Icon name="store" size={18} />
            </span>
            Sell here
          </button>
        </div>

        <DemoNotice />
      </div>
    </Page>
  );
}
