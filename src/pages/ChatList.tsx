import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppHeader, Page } from '../components/AppShell';
import { Card, DemoNotice, EmptyState } from '../components/ui';
import { useApp } from '../state/AppContext';
import { subscribeToThreads } from '../appwrite/chat';
import { isAppwriteConfigured } from '../appwrite/config';

export function ChatList() {
  const navigate = useNavigate();
  const { threads, setThreads, getProduct, getSeller, user } = useApp();

  // Subscribe to realtime thread updates
  useEffect(() => {
    if (!isAppwriteConfigured || !user?.id) return;
    const sub = subscribeToThreads(user.id, (thread) => {
      setThreads((prev) => {
        const idx = prev.findIndex((t) => t.id === thread.id);
        if (idx >= 0) {
          const updated = [...prev];
          updated[idx] = { ...updated[idx], ...thread };
          return updated;
        }
        return [thread, ...prev];
      });
    });
    return () => sub.unsubscribe();
  }, [user?.id]);

  return (
    <Page header={<AppHeader title="Messages" subtitle="Product-specific conversations" />}>
      <div className="stack">
        {threads.length === 0 ? (
          <EmptyState
            icon="chat"
            title="No conversations yet"
            body="Open a product and tap Chat to ask the seller a question."
            action={{ label: 'Browse products', onClick: () => navigate('/home') }}
          />
        ) : (
          <Card>
            {threads.map((thread) => {
              const product = getProduct(thread.productId);
              const seller = getSeller(thread.sellerId);
              return (
                <button
                  key={thread.id}
                  type="button"
                  className="thread"
                  onClick={() => navigate(`/chat/${thread.id}`)}
                >
                  <span className="thread__media">
                    {product ? <img src={product.photos[0]} alt="" /> : null}
                    {thread.unread > 0 ? <span className="thread__dot">{thread.unread}</span> : null}
                  </span>
                  <span className="thread__body">
                    <span className="thread__name" style={{ display: 'block' }}>
                      {seller?.storeName ?? thread.buyerName}
                    </span>
                    <span className="thread__last" style={{ display: 'block' }}>
                      {thread.lastMessage}
                    </span>
                    <span className="tiny" style={{ display: 'block', marginTop: 2 }}>
                      {product?.title}
                    </span>
                  </span>
                  <span className="thread__time">{thread.lastAt}</span>
                </button>
              );
            })}
          </Card>
        )}

        <DemoNotice>
          Messages are local in Part 1. Realtime product chat with Appwrite arrives in Part 9.
        </DemoNotice>
      </div>
    </Page>
  );
}
