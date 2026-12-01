import { useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { AppHeader, Page } from '../components/AppShell';
import { Button, Card, EmptyState, Notice } from '../components/ui';
import { Icon } from '../components/Icon';
import type { IconName } from '../components/Icon';
import { useApp } from '../state/AppContext';

const ICONS: Record<string, { icon: IconName; tint: string }> = {
  order: { icon: 'package', tint: '' },
  chat: { icon: 'chat', tint: 'notification__icon--orange' },
  promo: { icon: 'sparkles', tint: 'notification__icon--green' },
  system: { icon: 'shield', tint: '' },
};

export function Notifications() {
  const navigate = useNavigate();
  const { notifications, markAllNotificationsRead, markNotificationRead, unreadNotifications } = useApp();
  const [filter, setFilter] = useState<'all' | 'order' | 'chat' | 'promo' | 'system'>('all');

  const visible = filter === 'all' ? notifications : notifications.filter((n) => n.kind === filter);

  return (
    <Page header={<AppHeader title="Notifications" subtitle={`${unreadNotifications} unread`} back />}>
      <div className="stack">
        <div className="row row--between">
          <p className="tiny">Order updates, chat replies and island promos.</p>
          {unreadNotifications > 0 ? (
            <button type="button" className="link" onClick={markAllNotificationsRead}>
              Mark all read
            </button>
          ) : null}
        </div>

        <div className="pill-row">
          {['all', 'order', 'chat', 'promo', 'system'].map((key) => (
            <button
              key={key}
              type="button"
              className={`chip${filter === key ? ' is-active' : ''}`}
              onClick={() => setFilter(key as any)}
            >
              {key === 'all' ? 'All' : key.charAt(0).toUpperCase() + key.slice(1)}
            </button>
          ))}
        </div>

        {visible.length === 0 ? (
          <EmptyState icon="bell" title="No notifications" body="You are all caught up." />
        ) : (
          <Card>
            {visible.map((item) => {
              const meta = ICONS[item.kind] ?? ICONS.system;
              const isUnread = !item.read;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={`notification${isUnread ? ' is-unread' : ''}`}
                  onClick={() => {
                    if (isUnread) markNotificationRead(item.id);
                    if (item.kind === 'order') navigate('/orders');
                    else if (item.kind === 'chat') navigate('/chats');
                    else navigate('/home');
                  }}
                >
                  <span className={`notification__icon ${meta.tint}`}>
                    <Icon name={meta.icon} size={17} />
                  </span>
                  <span className="notification__body">
                    <span className="notification__title" style={{ display: 'block' }}>
                      {item.title}
                    </span>
                    <span className="notification__text" style={{ display: 'block' }}>
                      {item.body}
                    </span>
                    <span className="notification__time" style={{ display: 'block' }}>
                      {item.at}
                    </span>
                  </span>
                </button>
              );
            })}
          </Card>
        )}

        <Notice icon="bell">
          Order, chat and promo alerts appear here as they arrive. New accounts start with an empty
          inbox.
        </Notice>

        <Button variant="outline" block onClick={() => navigate('/profile')}>
          Notification settings
        </Button>
      </div>
    </Page>
  );
}
