import { useNavigate } from 'react-router-dom';
import type { Product } from '../types';
import { formatPeso } from '../lib/format';
import { useApp } from '../state/AppContext';
import { Icon } from './Icon';
import { cx } from './ui';

export function ProductCard({
  product,
  variant = 'grid',
}: {
  product: Product;
  variant?: 'grid' | 'wide' | 'rail';
}) {
  const navigate = useNavigate();
  const { favorites, toggleFavorite, getSeller, user, updateProduct, showToast } = useApp();
  const isFavorite = favorites.includes(product.id);
  const seller = getSeller(product.sellerId);

  return (
    <article
      className={cx(
        'product-card',
        variant === 'wide' && 'product-card--wide',
        variant === 'rail' && 'rail-card',
      )}
      onClick={() => navigate(`/product/${product.id}`)}
      role="button"
      tabIndex={0}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') navigate(`/product/${product.id}`);
      }}
    >
      <div className="product-card__media">
        <img src={product.photos[0]} alt={product.title} loading="lazy" />
        {product.condition === 'new' ? (
          <span className="badge badge--green product-card__flag">Local</span>
        ) : null}
        <button
          type="button"
          className={cx('product-card__fav', isFavorite && 'is-on')}
          aria-label={isFavorite ? 'Remove from favourites' : 'Save to favourites'}
          onClick={(event) => {
            event.stopPropagation();
            toggleFavorite(product.id);
          }}
        >
          <Icon name="heart" size={16} />
        </button>
        {user?.role === 'admin' && (
          <button
            type="button"
            className="product-card__flag-admin"
            aria-label="Flag product for moderation"
            onClick={(event) => {
              event.stopPropagation();
              void (async () => {
                await updateProduct(product.id, { flagged: true });
                showToast('Product flagged for review', 'success');
              })();
            }}
          >
            <Icon name="alert" size={16} />
          </button>
        )}
      </div>
      <div className="product-card__body">
        <p className="product-card__title">{product.title}</p>
        <p className="product-card__price">{formatPeso(product.price)}</p>
        <p className="product-card__meta">
          <Icon name="mapPin" size={11} />
          {product.barangay ? product.barangay : (seller?.location ?? product.location)}
        </p>
        <p className="product-card__meta">
          <Icon name="star" size={11} />
          {product.rating.toFixed(1)} · {product.sold} sold
        </p>
      </div>
    </article>
  );
}
