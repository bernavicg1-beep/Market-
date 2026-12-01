import { useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AppHeader, Page } from '../components/AppShell';
import { ProductCard } from '../components/ProductCard';
import { Button, EmptyState, IconButton, Notice } from '../components/ui';
import { Icon } from '../components/Icon';
import { useApp } from '../state/AppContext';

type SortKey = 'popular' | 'price_asc' | 'price_desc' | 'newest';

const SORTS: Array<{ key: SortKey; label: string }> = [
  { key: 'popular', label: 'Most popular' },
  { key: 'price_asc', label: 'Price: low to high' },
  { key: 'price_desc', label: 'Price: high to low' },
  { key: 'newest', label: 'Newest' },
];

export function Search() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { products, categories } = useApp();
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('popular');

  const categoryId = params.get('cat') ?? '';
  const activeCategory = categories.find((category) => category.id === categoryId);

  const results = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const filtered = products.filter((product) => {
      if (product.status !== 'active') return false;
      if (categoryId && product.categoryId !== categoryId) return false;
      if (!needle) return true;
      return (
        product.title.toLowerCase().includes(needle) ||
        product.description.toLowerCase().includes(needle) ||
        product.location.toLowerCase().includes(needle)
      );
    });

    return [...filtered].sort((a, b) => {
      switch (sort) {
        case 'price_asc':
          return a.price - b.price;
        case 'price_desc':
          return b.price - a.price;
        case 'newest':
          return b.createdAt.localeCompare(a.createdAt);
        default:
          return b.sold - a.sold;
      }
    });
  }, [categoryId, products, query, sort]);

  const setCategory = (id: string) => {
    const next = new URLSearchParams(params);
    if (id) next.set('cat', id);
    else next.delete('cat');
    setParams(next, { replace: true });
  };

  return (
    <Page header={<AppHeader title="Search" subtitle="Find island products" back />}>
      <div className="stack">
        <div className="searchbar">
          <Icon name="search" size={19} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search products, sellers or places"
            aria-label="Search products"
            autoFocus
          />
          {query ? <IconButton icon="x" label="Clear search" size={16} onClick={() => setQuery('')} /> : null}
        </div>

        <div className="pill-row">
          <button
            type="button"
            className={`chip${categoryId === '' ? ' is-active' : ''}`}
            onClick={() => setCategory('')}
          >
            All
          </button>
          {categories.map((category) => (
            <button
              key={category.id}
              type="button"
              className={`chip${categoryId === category.id ? ' is-active' : ''}`}
              onClick={() => setCategory(category.id)}
            >
              <span aria-hidden="true">{category.emoji}</span>
              {category.name}
            </button>
          ))}
        </div>

        <div className="row row--between">
          <p className="tiny">
            {results.length} result{results.length === 1 ? '' : 's'}
            {activeCategory ? ` in ${activeCategory.name}` : ''}
          </p>
          <select
            className="select"
            value={sort}
            onChange={(event) => setSort(event.target.value as SortKey)}
            aria-label="Sort results"
            style={{ width: 'auto', minHeight: 34, padding: '4px 32px 4px 10px', fontSize: 12 }}
          >
            {SORTS.map((option) => (
              <option key={option.key} value={option.key}>
                {option.label}
              </option>
            ))}
          </select>
        </div>

        {query.trim() === '' && !categoryId ? (
          <Notice icon="sparkles">
            Try <strong>lanzones</strong>, <strong>pastel</strong>, <strong>tablea</strong> or{' '}
            <strong>tote</strong>. Seller and product search will hit Appwrite indexes in Part 5.
          </Notice>
        ) : null}

        {results.length === 0 ? (
          <EmptyState
            icon="search"
            title="No products found"
            body="Try a different keyword or clear the category filter. New listings appear after seller approval."
            action={{ label: 'Clear filters', onClick: () => { setQuery(''); setCategory(''); } }}
          />
        ) : (
          <div className="stack stack--sm">
            {results.map((product) => (
              <ProductCard key={product.id} product={product} variant="wide" />
            ))}
          </div>
        )}

        <Button variant="ghost" size="sm" onClick={() => navigate('/categories')}>
          Browse all categories
        </Button>
      </div>
    </Page>
  );
}
