import { useMemo, useState, useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AppHeader, Page } from '../components/AppShell';
import { ProductCard } from '../components/ProductCard';
import { Button, Card, EmptyState, IconButton, Notice } from '../components/ui';
import { Icon } from '../components/Icon';
import { useApp } from '../state/AppContext';
import { CAMIGUIN_BARANGAYS, CAMIGUIN_MUNICIPALITIES } from '../lib/barangays';

type SortKey = 'popular' | 'price_asc' | 'price_desc' | 'newest';
type ConditionFilter = 'all' | 'new' | 'used' | 'refurbished';

const SORTS: Array<{ key: SortKey; label: string }> = [
  { key: 'popular', label: 'Most popular' },
  { key: 'price_asc', label: 'Price: low to high' },
  { key: 'price_desc', label: 'Price: high to low' },
  { key: 'newest', label: 'Newest' },
];

const CONDITIONS: Array<{ key: ConditionFilter; label: string }> = [
  { key: 'all', label: 'All conditions' },
  { key: 'new', label: 'New' },
  { key: 'used', label: 'Used' },
  { key: 'refurbished', label: 'Refurbished' },
];

export function Search() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const { products, categories } = useApp();
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [sort, setSort] = useState<SortKey>('popular');
  const [condition, setCondition] = useState<ConditionFilter>('all');
  const [priceMin, setPriceMin] = useState('');
  const [priceMax, setPriceMax] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [barangay, setBarangay] = useState('');

  const categoryId = params.get('cat') ?? '';
  const activeCategory = categories.find((category) => category.id === categoryId);

  // Debounce search query (300ms)
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (debounceTimer.current) clearTimeout(debounceTimer.current);
    debounceTimer.current = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 300);
    return () => {
      if (debounceTimer.current) clearTimeout(debounceTimer.current);
    };
  }, [query]);

  const results = useMemo(() => {
    const needle = debouncedQuery.toLowerCase();
    const minPrice = priceMin ? parseFloat(priceMin) : null;
    const maxPrice = priceMax ? parseFloat(priceMax) : null;

    const filtered = products.filter((product) => {
      if (product.status !== 'active') return false;
      if (categoryId && product.categoryId !== categoryId) return false;
      if (condition !== 'all' && product.condition !== condition) return false;
      if (minPrice !== null && product.price < minPrice) return false;
      if (maxPrice !== null && product.price > maxPrice) return false;
      if (barangay && product.barangay !== barangay) return false;
      if (!needle) return true;
      return (
        product.title.toLowerCase().includes(needle) ||
        product.description.toLowerCase().includes(needle) ||
        product.location.toLowerCase().includes(needle) ||
        (product.barangay?.toLowerCase().includes(needle) ?? false)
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
  }, [categoryId, products, debouncedQuery, sort, condition, priceMin, priceMax, barangay]);

  const setCategory = (id: string) => {
    const next = new URLSearchParams(params);
    if (id) next.set('cat', id);
    else next.delete('cat');
    setParams(next, { replace: true });
  };

  const clearFilters = () => {
    setQuery('');
    setDebouncedQuery('');
    setCondition('all');
    setPriceMin('');
    setPriceMax('');
    setCategory('');
    setBarangay('');
    setSort('popular');
  };

  const hasActiveFilters = condition !== 'all' || priceMin || priceMax || categoryId || debouncedQuery || barangay;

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

        {/* Barangay / municipality filter */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <label className="tiny" style={{ minWidth: 60, whiteSpace: 'nowrap' }}>Area</label>
          <select
            className="select"
            value={barangay}
            onChange={(event) => setBarangay(event.target.value)}
            style={{ flex: 1, minHeight: 34, padding: '4px 32px 4px 10px', fontSize: 12 }}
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

        {/* Advanced filter toggle */}
        <button
          type="button"
          className="link"
          style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13 }}
          onClick={() => setShowFilters(!showFilters)}
        >
          <Icon name="chevronRight" size={14} />
          {showFilters ? 'Hide filters' : 'Show filters'}
          {hasActiveFilters && !showFilters ? (
            <span style={{ color: 'var(--ocean, #0ea5e9)', marginLeft: 4 }}>•</span>
          ) : null}
        </button>

        {showFilters && (
          <Card>
            <div className="stack stack--sm">
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <label className="tiny" style={{ minWidth: 60 }}>Condition</label>
                <select
                  className="select"
                  value={condition}
                  onChange={(event) => setCondition(event.target.value as ConditionFilter)}
                  style={{ flex: 1, minHeight: 34, padding: '4px 32px 4px 10px', fontSize: 12 }}
                >
                  {CONDITIONS.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <label className="tiny" style={{ minWidth: 60 }}>Price</label>
                <input
                  type="number"
                  className="input"
                  placeholder="Min"
                  value={priceMin}
                  onChange={(event) => setPriceMin(event.target.value)}
                  style={{ flex: 1, minHeight: 34, padding: '4px 8px', fontSize: 12 }}
                />
                <span className="tiny">to</span>
                <input
                  type="number"
                  className="input"
                  placeholder="Max"
                  value={priceMax}
                  onChange={(event) => setPriceMax(event.target.value)}
                  style={{ flex: 1, minHeight: 34, padding: '4px 8px', fontSize: 12 }}
                />
              </div>

              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <label className="tiny" style={{ minWidth: 60 }}>Sort by</label>
                <select
                  className="select"
                  value={sort}
                  onChange={(event) => setSort(event.target.value as SortKey)}
                  style={{ flex: 1, minHeight: 34, padding: '4px 32px 4px 10px', fontSize: 12 }}
                >
                  {SORTS.map((option) => (
                    <option key={option.key} value={option.key}>
                      {option.label}
                    </option>
                  ))}
                </select>
              </div>

              {hasActiveFilters && (
                <Button variant="ghost" size="sm" onClick={clearFilters}>
                  Clear all filters
                </Button>
              )}
            </div>
          </Card>
        )}

        <div className="row row--between">
          <p className="tiny">
            {results.length} result{results.length === 1 ? '' : 's'}
            {activeCategory ? ` in ${activeCategory.name}` : ''}
          </p>
          {!showFilters && (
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
          )}
        </div>

        {debouncedQuery === '' && !categoryId && condition === 'all' && !priceMin && !priceMax && !barangay ? (
          <Notice icon="sparkles">
            Try <strong>lanzones</strong>, <strong>pastel</strong>, <strong>tablea</strong> or{' '}
            <strong>tote</strong>. Seller and product search will hit Appwrite indexes in Part 5.
          </Notice>
        ) : null}

        {results.length === 0 ? (
          <EmptyState
            icon="search"
            title="No products found"
            body="Try a different keyword or clear the filters. New listings appear after seller approval."
            action={{ label: 'Clear filters', onClick: clearFilters }}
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
