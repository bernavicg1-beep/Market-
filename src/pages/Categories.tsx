import { useNavigate } from 'react-router-dom';
import { AppHeader, HeaderActions, Page } from '../components/AppShell';
import { Card, DemoNotice, SectionHeader } from '../components/ui';
import { Icon } from '../components/Icon';
import { useApp } from '../state/AppContext';

export function Categories() {
  const navigate = useNavigate();
  const { categories, products } = useApp();

  const countFor = (categoryId: string) =>
    products.filter((product) => product.categoryId === categoryId && product.status === 'active').length;

  return (
    <Page
      header={<AppHeader title="Categories" subtitle="Everything sold around the island" actions={<HeaderActions />} />}
    >
      <div className="stack">
        <div className="grid-2">
          {categories.map((category) => (
            <button
              key={category.id}
              type="button"
              className="category-tile"
              onClick={() => navigate(`/search?cat=${category.id}`)}
              style={{ alignItems: 'flex-start', textAlign: 'left' }}
            >
              <span className={`category-tile__emoji category-tile__emoji--${category.tint}`} aria-hidden="true">
                {category.emoji}
              </span>
              <span className="category-tile__name">{category.name}</span>
              <span className="tiny">{countFor(category.id)} listings</span>
              <span className="row" style={{ gap: 4, color: 'var(--ocean-600)', fontSize: 11.5, fontWeight: 700 }}>
                Browse
                <Icon name="arrowRight" size={13} />
              </span>
            </button>
          ))}
        </div>

        <section className="section">
          <SectionHeader title="Popular searches" />
          <Card>
            <div className="row row--wrap">
              {['Lanzones', 'Pastel', 'Tablea', 'Abaca bag', 'Fresh tuna', 'Kalamay'].map((term) => (
                <button
                  key={term}
                  type="button"
                  className="chip"
                  onClick={() => navigate(`/search?q=${encodeURIComponent(term)}`)}
                >
                  {term}
                </button>
              ))}
            </div>
          </Card>
        </section>

        <Card tint>
          <div className="seller-row">
            <span className="quick-action__icon quick-action__icon--green">
              <Icon name="store" size={19} />
            </span>
            <div style={{ flex: 1 }}>
              <p className="h3">Selling on Camiguin Market</p>
              <p className="tiny">Free storefront, pickup pin and chat with buyers.</p>
            </div>
            <button type="button" className="link" onClick={() => navigate('/seller')}>
              Open
            </button>
          </div>
        </Card>

        <DemoNotice />
      </div>
    </Page>
  );
}
