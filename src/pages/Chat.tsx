import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AppHeader } from '../components/AppShell';
import { EmptyState, IconButton, Notice } from '../components/ui';
import { Icon } from '../components/Icon';
import { formatPeso } from '../lib/format';
import { useApp } from '../state/AppContext';

export function Chat() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { threads, messages, sendMessage, getProduct, getSeller } = useApp();
  const [draft, setDraft] = useState('');
  const logRef = useRef<HTMLDivElement>(null);

  const thread = threads.find((item) => item.id === id);
  const threadMessages = useMemo(
    () => messages.filter((message) => message.threadId === id),
    [messages, id],
  );

  useEffect(() => {
    const node = logRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [threadMessages.length]);

  if (!thread) {
    return (
      <div className="app-shell">
        <div className="screen">
          <AppHeader title="Chat" back />
          <main className="screen-body">
            <EmptyState
              icon="chat"
              title="Conversation not found"
              body="Pick a conversation from your message list."
              action={{ label: 'Open messages', onClick: () => navigate('/chats') }}
            />
          </main>
        </div>
      </div>
    );
  }

  const product = getProduct(thread.productId);
  const seller = getSeller(thread.sellerId);

  const send = (event: React.FormEvent) => {
    event.preventDefault();
    if (!draft.trim()) return;
    sendMessage(thread.id, draft);
    setDraft('');
  };

  return (
    <div className="app-shell">
      <div className="screen chat-screen">
        <AppHeader
          title={seller?.storeName ?? thread.buyerName}
          subtitle={seller ? `${seller.responseTime} · ${seller.location}` : 'Seller'}
          back
          actions={
            <IconButton
              icon="store"
              label="Open storefront"
              onClick={() => navigate(`/store/${thread.sellerId}`)}
            />
          }
        />

        {product ? (
          <button
            type="button"
            className="chat-context"
            style={{ textAlign: 'left', border: 0, borderBottom: '1px solid var(--line)', width: '100%' }}
            onClick={() => navigate(`/product/${product.id}`)}
          >
            <span className="chat-context__media">
              <img src={product.photos[0]} alt="" />
            </span>
            <span style={{ flex: 1, minWidth: 0 }}>
              <span className="h3" style={{ display: 'block' }}>
                {product.title}
              </span>
              <span className="tiny">
                {formatPeso(product.price)} · {product.location}
              </span>
            </span>
            <Icon name="chevronRight" size={18} />
          </button>
        ) : null}

        <div className="chat-log" ref={logRef}>
          <Notice icon="lock">
            This conversation is about one product only. Keep payments inside the checkout flow.
          </Notice>
          {threadMessages.map((message) => (
            <div key={message.id} className={`bubble bubble--${message.from}`}>
              {message.text}
              <span className="bubble__time">{message.at}</span>
            </div>
          ))}
        </div>

        <form className="chat-composer" onSubmit={send}>
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Ask about stock, pickup or delivery…"
            aria-label="Message"
          />
          <button type="submit" className="chat-send" aria-label="Send message" disabled={!draft.trim()}>
            <Icon name="arrowRight" size={19} />
          </button>
        </form>
      </div>
    </div>
  );
}
