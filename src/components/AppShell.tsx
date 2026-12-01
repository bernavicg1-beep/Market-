import type { ReactNode } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { Icon } from './Icon';
import type { IconName } from './Icon';
import { useApp } from '../state/AppContext';
import { cx } from './ui';

/* ---------------- Header ---------------- */

interface AppHeaderProps {
  title: string;
  subtitle?: string;
  back?: boolean;
  actions?: ReactNode;
}

export function AppHeader({ title, subtitle, back = false, actions }: AppHeaderProps) {
  const navigate = useNavigate();
  return (
    <header className="app-header">
      {back ? (
        <button type="button" className="icon-btn" aria-label="Go back" onClick={() => navigate(-1)}>
          <Icon name="chevronLeft" size={22} />
        </button>
      ) : null}
      <div className="app-header__titles">
        <p className="app-header__title">{title}</p>
        {subtitle ? <p className="app-header__subtitle">{subtitle}</p> : null}
      </div>
      {actions ? <div className="app-header__actions">{actions}</div> : null}
    </header>
  );
}

/* ---------------- Bottom navigation ---------------- */

const NAV_ITEMS: Array<{ to: string; label: string; icon: IconName; end?: boolean }> = [
  { to: '/home', label: 'Home', icon: 'home' },
  { to: '/search', label: 'Search', icon: 'search' },
  { to: '/categories', label: 'Categories', icon: 'grid' },
  { to: '/chats', label: 'Chats', icon: 'chat' },
  { to: '/profile', label: 'Profile', icon: 'user' },
];

export function BottomNav() {
  return (
    <nav className="bottom-nav" aria-label="Main navigation">
      {NAV_ITEMS.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          className={({ isActive }) => cx('bottom-nav__item', isActive && 'is-active')}
        >
          <Icon name={item.icon} size={21} />
          <span>{item.label}</span>
          <span className="bottom-nav__dot" />
        </NavLink>
      ))}
    </nav>
  );
}

/* ---------------- Page wrapper ---------------- */

export function Page({
  header,
  children,
  nav = true,
  footer,
}: {
  header?: ReactNode;
  children: ReactNode;
  nav?: boolean;
  footer?: ReactNode;
}) {
  return (
    <div className="app-shell">
      <div className="screen">
        {header}
        <main className="screen-body">{children}</main>
        {footer}
        {nav ? <BottomNav /> : null}
      </div>
    </div>
  );
}

/* ---------------- Cart / bell actions for headers ---------------- */

export function HeaderActions({ showBell = true }: { showBell?: boolean }) {
  const navigate = useNavigate();
  const { cartCount, unreadNotifications } = useApp();
  return (
    <>
      {showBell ? (
        <button
          type="button"
          className="icon-btn"
          aria-label="Notifications"
          onClick={() => navigate('/notifications')}
        >
          <Icon name="bell" size={21} />
          {unreadNotifications > 0 ? (
            <span className="icon-btn__badge">{unreadNotifications}</span>
          ) : null}
        </button>
      ) : null}
      <button
        type="button"
        className="icon-btn"
        aria-label="Cart"
        onClick={() => navigate('/cart')}
      >
        <Icon name="cart" size={21} />
        {cartCount > 0 ? <span className="icon-btn__badge">{cartCount}</span> : null}
      </button>
    </>
  );
}
