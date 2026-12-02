import { useState, useEffect } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Button, EmptyState, Notice, Rating } from '../components/ui';
import { Icon } from '../components/Icon';
import { formatPeso } from '../lib/format';
import { useApp } from '../state/AppContext';
import { getReviewsForProduct, createReview } from '../appwrite/reviews';
import type { Review } from '../types';

export function ProductDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { getProduct, getSeller, getCategory, addToCart, favorites, toggleFavorite, threads, showToast, isRestockAlertEnabled, toggleRestockAlertForProduct, user } = useApp();
  const [quantity, setQuantity] = useState(1);
  const [activePhoto, setActivePhoto] = useState(0);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewTitle, setReviewTitle] = useState('');
  const [reviewBody, setReviewBody] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  const product = id ? getProduct(id) : undefined;

  // Load reviews when product changes
  useEffect(() => {
    if (!product) return;
    let active = true;
    void (async () => {
      try {
        const result = await getReviewsForProduct(product.id);
        if (active) setReviews(result);
      } catch {
        // Reviews collection may not exist yet
      }
    })();
    return () => { active = false; };
  }, [product?.id]);

  if (!product) {
    return (
      <div className="app-shell">
        <div className="screen">
          <main className="screen-body screen-body--plain">
            <EmptyState
              icon="package"
              title="Product not found"
              body="This listing may have been removed or archived by the seller."
              action={{ label: 'Back to home', onClick: () => navigate('/home') }}
            />
          </main>
        </div>
      </div>
    );
  }

  const seller = getSeller(product.sellerId);
  const category = getCategory(product.categoryId);
  const isFavorite = favorites.includes(product.id);
  const thread = threads.find((item) => item.sellerId === product.sellerId);

  const add = () => {
    addToCart(product.id, quantity);
    showToast(`${quantity} × ${product.title} added to cart`, 'success');
  };

  const handleSubmitReview = async () => {
    if (!user || !product) return;
    setSubmittingReview(true);
    try {
      const review = await createReview(
        product.id,
        user.id,
        user.name ?? 'Anonymous',
        reviewRating,
        reviewTitle.trim() || undefined,
        reviewBody.trim() || undefined
      );
      setReviews((prev) => [review, ...prev]);
      setReviewTitle('');
      setReviewBody('');
      setReviewRating(5);
      showToast('Review submitted!', 'success');
    } catch (err) {
      console.error('Failed to submit review:', err);
      showToast('Failed to submit review', 'default');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <div className="app-shell">
      <div className="screen">
        <main className="screen-body screen-body--plain" style={{ gap: 16 }}>
          <div className="gallery">
            <button type="button" className="gallery__back" aria-label="Go back" onClick={() => navigate(-1)}>
              <Icon name="chevronLeft" size={20} />
            </button>
            <img src={product.photos[activePhoto]} alt={product.title} />
          </div>

          {product.photos.length > 1 ? (
            <div className="gallery__thumbs" style={{ margin: '-16px -16px 0' }}>
              {product.photos.map((photo, index) => (
                <button
                  key={photo + index}
                  type="button"
                  className={`gallery__thumb${index === activePhoto ? ' is-active' : ''}`}
                  onClick={() => setActivePhoto(index)}
                  aria-label={`Photo ${index + 1}`}
                >
                  <img src={photo} alt="" />
                </button>
              ))}
            </div>
          ) : null}

          <div className="stack" style={{ padding: '0 16px' }}>
            <div className="row row--between">
              <span className="badge badge--ocean">{category?.name ?? 'Local product'}</span>
              <button
                type="button"
                className="icon-btn"
                aria-label={isFavorite ? 'Remove from favourites' : 'Save to favourites'}
                onClick={() => toggleFavorite(product.id)}
                style={{ color: isFavorite ? '#e0245e' : 'var(--navy-800)' }}
              >
                <Icon name="heart" size={20} />
              </button>
            </div>

            <div>
              <h1 className="detail-title">{product.title}</h1>
              <div className="row" style={{ marginTop: 6 }}>
                <Rating value={product.rating} count={product.reviewCount} />
                <span className="tiny">· {product.sold} sold</span>
              </div>
            </div>

            <div className="row row--between">
              <p className="detail-price">{formatPeso(product.price)}</p>
              <span className={`badge ${product.stock > 0 ? 'badge--green' : 'badge--danger'}`}>
                {product.stock > 0 ? `${product.stock} in stock` : 'Out of stock'}
              </span>
            </div>

            {product.stock === 0 && (
              <div className="row row--between" style={{ marginTop: 8, gap: 8 }}>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={
                    isRestockAlertEnabled(product.id)
                      ? 'Disable restock alerts for this product'
                      : 'Enable restock alerts for this product'
                  }
                  onClick={() => toggleRestockAlertForProduct(product.id, !isRestockAlertEnabled(product.id))}
                  style={{ color: isRestockAlertEnabled(product.id) ? '#e0245e' : 'var(--navy-800)' }}
                >
                  <Icon name="heart" size={20} />
                  <span className="muted" style={{ fontSize: 11, marginLeft: 4 }}>Notify when restocked</span>
                </button>
              </div>
            )}

            <div className="detail-facts">
              <div className="fact">
                <p className="fact__value" style={{ textTransform: 'capitalize' }}>
                  {product.condition}
                </p>
                <p className="fact__label">Condition</p>
              </div>
              <div className="fact">
                <p className="fact__value">{product.barangay || product.location.split(',')[0]}</p>
                <p className="fact__label">Pickup area</p>
              </div>
              <div className="fact">
                <p className="fact__value">Island</p>
                <p className="fact__label">Delivery</p>
              </div>
            </div>

            {seller ? (
              <button
                type="button"
                className="card"
                style={{ textAlign: 'left', width: '100%' }}
                onClick={() => navigate(`/store/${seller.id}`)}
              >
                <div className="seller-row">
                  <span className="avatar">{seller.storeName.slice(0, 2).toUpperCase()}</span>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p className="h3">
                      {seller.storeName}{' '}
                      {seller.verified ? <span className="badge badge--green">Verified</span> : null}
                    </p>
                    <p className="tiny">
                      {seller.location} · ⭐ {seller.rating} ({seller.reviewCount}) · {seller.responseTime}
                    </p>
                  </div>
                  <Icon name="chevronRight" size={18} />
                </div>
              </button>
            ) : null}

            <section className="section">
              <h2 className="section__title">Product details</h2>
              <p className="muted" style={{ fontSize: 13.5 }}>
                {product.description}
              </p>
            </section>

            <section className="section" style={{ marginTop: 24 }}>
              <h2 className="section__title">Reviews</h2>
              <div className="row row--between" style={{ gap: 8 }}>
                {reviews.length > 0 ? (
                  <div style={{ flex: 1 }}>
                    {reviews.map((review, i) => (
                      <div key={i} style={{ borderBottom: '1px solid var(--muted)', paddingBottom: i < reviews.length - 1 ? 16 : 0, marginBottom: 16 } }>
                        <div className="row row--between" style={{ gap: 8, alignItems: 'flex-start' }}>
                          <div style={{ flexShrink: 0 }}>
                            <span className="h4" style={{ fontSize: 14 }}>
                              ⭐ {review.rating.toFixed(1)}
                            </span>
                            <span className="tiny" style={{ color: 'var(--muted)' }}>
                              · {review.userName}
                            </span>
                          </div>
                          <div style={{ flex: 1 }}>
                            <p className="muted" style={{ fontSize: 13 }}>
                              {review.title || ''}
                            </p>
                            <p className="muted" style={{ fontSize: 13, marginTop: 4 }}>
                              {review.body || ''}
                            </p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ flex: 1, color: 'var(--muted)' }}>
                    <p>Be the first to review this product</p>
                  </div>
                )}

                {/* Review submission form for signed-in users */}
                {user && (
                  <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--muted)' }}>
                    <p className="h4" style={{ marginBottom: 8 }}>Write a review</p>
                    <div className="row" style={{ gap: 4, marginBottom: 8 }}>
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setReviewRating(star)}
                          style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 2, fontSize: 18 }}
                          aria-label={`${star} star`}
                        >
                          {star <= reviewRating ? '⭐' : '☆'}
                        </button>
                      ))}
                    </div>
                    <input
                      type="text"
                      placeholder="Review title (optional)"
                      value={reviewTitle}
                      onChange={(e) => setReviewTitle(e.target.value)}
                      style={{ width: '100%', padding: 8, marginBottom: 8, borderRadius: 4, border: '1px solid var(--muted)' }}
                    />
                    <textarea
                      placeholder="Share your experience (optional)"
                      value={reviewBody}
                      onChange={(e) => setReviewBody(e.target.value)}
                      rows={3}
                      style={{ width: '100%', padding: 8, marginBottom: 8, borderRadius: 4, border: '1px solid var(--muted)', resize: 'vertical' }}
                    />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleSubmitReview}
                      disabled={submittingReview}
                    >
                      {submittingReview ? 'Submitting...' : 'Submit review'}
                    </Button>
                  </div>
                )}
              </div>
            </section>

            <Notice icon="mapPin">
              <strong>Pickup & delivery.</strong> Coordinate the exact pickup pin with the seller in chat.
              Map pin selection arrives in Part 10; delivery is arranged per seller.
            </Notice>

            <div className="row row--between">
              <span className="h3">Quantity</span>
              <div className="stepper">
                <button
                  type="button"
                  aria-label="Decrease quantity"
                  onClick={() => setQuantity((current) => Math.max(1, current - 1))}
                >
                  <Icon name="minus" size={15} />
                </button>
                <span>{quantity}</span>
                <button
                  type="button"
                  aria-label="Increase quantity"
                  onClick={() => setQuantity((current) => Math.min(product.stock || 1, current + 1))}
                >
                  <Icon name="plus" size={15} />
                </button>
              </div>
            </div>

            <div style={{ height: 4 }} />
          </div>
        </main>

        <div className="sticky-actions">
          <Button
            variant="outline"
            onClick={() => navigate(thread ? `/chat/${thread.id}` : '/chats')}
            aria-label="Chat with seller"
          >
            <Icon name="chat" size={18} />
            Chat
          </Button>
          <Button
            variant="primary"
            onClick={add}
            disabled={product.stock === 0}
          >
            <Icon name="cart" size={18} />
            Add to cart
          </Button>
          <Button
            variant="accent"
            onClick={() => {
              add();
              navigate('/checkout');
            }}
            disabled={product.stock === 0}
          >
            Buy now
          </Button>
        </div>
      </div>
    </div>
  );
}
