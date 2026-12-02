import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppHeader, HeaderActions, Page } from '../components/AppShell';
import { ProductCard } from '../components/ProductCard';
import { EmptyState, SectionHeader } from '../components/ui';
import { Icon } from '../components/Icon';
import { useApp } from '../state/AppContext';

export function Wishlist() {
  const navigate = useNavigate();
  const { products, favorites, toggleFavorite, isRestockAlertEnabled, toggleRestockAlertForProduct, showToast } = useApp();

  const favoritedProducts = useMemo(
    () => favorites.map((id) => products.find((p) => p.id === id)).filter(Boolean) as typeof products,
    [favorites, products],
  );

  const outOfStock = favoritedProducts.filter((p) => p.stock === 0);
  const inStock = favoritedProducts.filter((p) => p.stock > 0);

  return (
    <Page
      header={
        <AppHeader
          title="My wishlist"
          subtitle={`${favoritedProducts.length} saved item${favoritedProducts.length === 1 ? '' : 's'}`}
          actions={<HeaderActions />}
        />
      }
    >
      <div className="stack">
        {favoritedProducts.length === 0 ? (
          <EmptyState
            icon="heart"
            title="No saved items yet"
            body="Tap the heart on any product to save it here for later."
            action={{ label: 'Browse products', onClick: () => navigate('/home') }}
          />
        ) : (
          <>
            {outOfStock.length > 0 && (
              <section className="section" style={{ marginTop: 8 }}>
                <SectionHeader
                  title="Out of stock"
                  action={`${outOfStock.length} item${outOfStock.length === 1 ? '' : 's'}`}
                />
                <div className="product-grid">
                  {outOfStock.map((product) => (
                    <div key={product.id} className="wishlist-item">
                      <ProductCard
                        product={product}
                      />
                      <div className="row row--between" style={{ marginTop: 8, gap: 8 }}>
                        <span className="badge badge--danger">Out of stock</span>
                        <div className="row" style={{ gap: 8 }}>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label={
                              isRestockAlertEnabled(product.id)
                                ? 'Disable restock alerts'
                                : 'Enable restock alerts'
                            }
                            onClick={() =>
                              toggleRestockAlertForProduct(
                                product.id,
                                !isRestockAlertEnabled(product.id),
                              )
                            }
                            style={{
                              color: isRestockAlertEnabled(product.id)
                                ? '#e0245e'
                                : 'var(--navy-800)',
                            }}
                          >
                            <Icon name="heart" size={18} />
                            <span className="muted" style={{ fontSize: 11, marginLeft: 4 }}>
                              {isRestockAlertEnabled(product.id) ? 'Alerts on' : 'Notify me'}
                            </span>
                          </button>
                          <button
                            type="button"
                            className="icon-btn"
                            aria-label="Remove from wishlist"
                            onClick={() => {
                              toggleFavorite(product.id);
                              showToast('Removed from wishlist', 'default');
                            }}
                            style={{ color: 'var(--navy-800)' }}
                          >
                            <Icon name="trash" size={18} />
                            <span className="muted" style={{ fontSize: 11, marginLeft: 4 }}>
                              Remove
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {inStock.length > 0 && (
              <section className="section" style={{ marginTop: 16 }}>
                <SectionHeader
                  title="In stock"
                  action={`${inStock.length} item${inStock.length === 1 ? '' : 's'}`}
                />
                <div className="product-grid">
                  {inStock.map((product) => (
                    <div key={product.id} className="wishlist-item">
                      <ProductCard
                        product={product}
                      />
                      <div className="row row--between" style={{ marginTop: 8, gap: 8 }}>
                        <span className="badge badge--green">{product.stock} in stock</span>
                        <button
                          type="button"
                          className="icon-btn"
                          aria-label="Remove from wishlist"
                          onClick={() => {
                            toggleFavorite(product.id);
                            showToast('Removed from wishlist', 'default');
                          }}
                          style={{ color: 'var(--navy-800)' }}
                        >
                          <Icon name="heart" size={18} />
                          <span className="muted" style={{ fontSize: 11, marginLeft: 4 }}>
                            Remove
                          </span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </Page>
  );
}
