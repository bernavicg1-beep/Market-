import { useNavigate } from 'react-router-dom';
import { Button } from '../components/ui';
import { Icon } from '../components/Icon';

const FEATURES = [
  { icon: 'shield' as const, text: 'Verified Camiguin sellers' },
  { icon: 'package' as const, text: 'Pickup pins or island delivery' },
  { icon: 'chat' as const, text: 'Chat directly with the seller' },
];

export function Welcome() {
  const navigate = useNavigate();

  return (
    <div className="app-shell app-shell--solid">
      <div className="hero">
        <div className="row" style={{ gap: 10, marginBottom: 18 }}>
          <span className="brand-mark" style={{ width: 44, height: 44, borderRadius: 14, fontSize: 15 }}>
            COM
          </span>
          <div>
            <p style={{ fontSize: 14, fontWeight: 800, letterSpacing: '-0.01em' }}>Camiguin Market</p>
            <p style={{ fontSize: 10.5, letterSpacing: '0.14em', textTransform: 'uppercase', opacity: 0.7 }}>
              Camiguin Online Market
            </p>
          </div>
        </div>

        <p className="hero__tagline">Shop Local. Support Camiguin.</p>
        <h1 className="hero__title">
          Island goods,
          <br />
          straight from
          <br />
          your neighbours.
        </h1>
        <p className="hero__body">
          Lanzones, pastel, tablea, fresh catch and handmade crafts — ordered from the people who make
          and grow them.
        </p>

        <div className="stack stack--sm" style={{ marginTop: 18 }}>
          {FEATURES.map((feature) => (
            <p key={feature.text} className="hero__feature">
              <Icon name={feature.icon} size={15} />
              {feature.text}
            </p>
          ))}
        </div>

        <div className="hero__actions">
          <Button variant="accent" size="lg" block onClick={() => navigate('/register')}>
            Create an account
            <Icon name="arrowRight" size={18} />
          </Button>
          <Button variant="outline" size="lg" block onClick={() => navigate('/login')}>
            I already have an account
          </Button>
          <button type="button" className="link" style={{ color: 'rgba(255,255,255,0.8)', textAlign: 'center' }} onClick={() => navigate('/home')}>
            Browse as guest
          </button>
        </div>
      </div>
    </div>
  );
}
