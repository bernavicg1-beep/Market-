import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AppHeader } from '../components/AppShell';
import { EmptyState, IconButton, Notice } from '../components/ui';
import { Icon } from '../components/Icon';
import { formatPeso, statusLabel } from '../lib/format';
import { useApp } from '../state/AppContext';
import { getMessageText, isImageMessage, isOrderCardMessage, toUserId } from '../types';
import type { ChatMessage } from '../types';
import type { MessageStatus } from '../types';
import { subscribeToThreadMessages } from '../appwrite/chat';
import { isAppwriteConfigured } from '../appwrite/config';

export function Chat() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { threads, messages, setMessages, sendMessage, sendImageMessage, setTyping, markThreadRead, getProduct, getSeller, user } = useApp();
  const [draft, setDraft] = useState('');

  const logRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const threadMessages = useMemo(
    () => messages.filter((message) => message.threadId === id),
    [messages, id],
  );

  const thread = threads.find((item) => item.id === id);

  useEffect(() => {
    const node = logRef.current;
    if (node) node.scrollTop = node.scrollHeight;
  }, [threadMessages.length]);

  // Mark thread as read when viewing
  useEffect(() => {
    if (id) {
      markThreadRead(id);
    }
  }, [id, markThreadRead]);

  // Subscribe to realtime messages for this thread
  useEffect(() => {
    if (!id || !isAppwriteConfigured) return;
    const sub = subscribeToThreadMessages(id, (msg) => {
      setMessages((prev) => {
        // Dedup: skip messages already in state
        if (prev.some((m) => m.id === msg.id)) return prev;
        // Skip messages from the current user (already added optimistically)
        if (msg.senderId && user?.id && msg.senderId === toUserId(user.id)) return prev;
        return [...prev, msg];
      });
    });
    return () => sub.unsubscribe();
  }, [id, setMessages, user]);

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

  const handleTyping = (value: string) => {
    setDraft(value);
    setTyping(thread.id, value.trim().length > 0);
  };

  const handleImageSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    // Reset file input
    if (fileInputRef.current) fileInputRef.current.value = '';

    try {
      const { getSignedUploadUrl, getOptimizedUrl } = await import('../lib/cloudinary');
      const { uploadUrl, uploadPreset, folder } = getSignedUploadUrl({
        folder: 'camiguin-market/chat',
        uploadPreset: 'camiguin_market_products',
      });

      const formData = new FormData();
      formData.append('file', file);
      formData.append('upload_preset', uploadPreset);
      if (folder) formData.append('folder', folder);

      const uploadResponse = await fetch(uploadUrl, {
        method: 'POST',
        body: formData,
      });

      if (!uploadResponse.ok) {
        const errText = await uploadResponse.text();
        throw new Error(`Cloudinary upload failed: ${errText}`);
      }

      const result = await uploadResponse.json();
      const publicId = result.public_id || `camiguin-market/chat/${Date.now()}`;
      const cloudinaryUrl = getOptimizedUrl(publicId, { width: 600, quality: 80 });

      sendImageMessage(thread.id, cloudinaryUrl, file.name);
    } catch (err) {
      console.error('Image upload failed:', err);
      // Fallback to local object URL
      const url = URL.createObjectURL(file);
      sendImageMessage(thread.id, url, file.name);
    }
  };

  const renderCheckmarks = (isMe: boolean, status: MessageStatus) => (
    <>
      {isMe && status === 'read' && (
        <span style={{ marginLeft: 4, fontSize: 10, opacity: 0.7, color: '#4FC3F7' }}>✓✓</span>
      )}
      {isMe && status === 'delivered' && (
        <span style={{ marginLeft: 4, fontSize: 10, opacity: 0.7 }}>✓✓</span>
      )}
      {isMe && status === 'sent' && (
        <span style={{ marginLeft: 4, fontSize: 10, opacity: 0.7 }}>✓</span>
      )}
    </>
  );

  const renderMessageBubble = (message: ChatMessage) => {
    const isMe = message.from === 'me';
    const text = getMessageText(message);
    const statusClass = message.status === 'read' ? 'bubble--read' : message.status === 'sent' ? 'bubble--sent' : '';

    if (isOrderCardMessage(message)) {
      const card = message.content;
      return (
        <div key={message.id} className={`bubble bubble--${isMe ? 'me' : 'them'} ${statusClass}`} style={{ maxWidth: '85%' }}>
          <div style={{ padding: 4 }}>
            <div style={{ fontWeight: 600, marginBottom: 4, fontSize: 13 }}>
              📋 Order {card.orderCode}
            </div>
            <div style={{ fontSize: 12, color: 'var(--muted, #666)', marginBottom: 8 }}>
              Status: {statusLabel[card.status] ?? card.status} · Total: ₱{card.total.toLocaleString()}
            </div>
            {card.items.map((item, i) => (
              <div key={i} style={{ fontSize: 12, marginBottom: 2 }}>
                {item.quantity}× {item.title} — ₱{(item.price * item.quantity).toLocaleString()}
              </div>
            ))}
          </div>
          <span className="bubble__time">
            {message.at}
            {renderCheckmarks(isMe, message.status)}
          </span>
        </div>
      );
    }

    return (
      <div key={message.id} className={`bubble bubble--${isMe ? 'me' : 'them'} ${statusClass}`}>
        {isImageMessage(message) ? (
          <img src={message.content.url} alt={message.content.alt ?? ''} className="bubble__image" style={{ maxWidth: 200, borderRadius: 8 }} />
        ) : (
          <span className="bubble__text">{text}</span>
        )}
        <span className="bubble__time">
          {message.at}
          {renderCheckmarks(isMe, message.status)}
        </span>
      </div>
    );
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
          {threadMessages.map(renderMessageBubble)}

          {/* Typing indicator */}
          {thread.typingParticipant && (
            <div style={{ marginTop: 8, padding: '6px 10px', background: 'var(--surface-secondary, #f0f0f0)', borderRadius: 8, display: 'inline-block' }}>
              <span style={{ fontSize: 12, color: 'var(--muted, #666)' }}>
                {thread.typingParticipant} is typing...
              </span>
            </div>
          )}
        </div>

        <form className="chat-composer" onSubmit={send}>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={handleImageSelect}
          />
          <button
            type="button"
            className="chat-send"
            aria-label="Attach image"
            onClick={() => fileInputRef.current?.click()}
            style={{ background: 'var(--surface-secondary, #e0e0e0)' }}
          >
            <Icon name="camera" size={19} />
          </button>
          <input
            value={draft}
            onChange={(event) => handleTyping(event.target.value)}
            placeholder="Ask about stock, pickup or delivery…"
            aria-label="Message"
          />
          <button
            type="submit"
            className="chat-send"
            aria-label="Send message"
            disabled={!draft.trim()}
          >
            <Icon name="arrowRight" size={19} />
          </button>
        </form>
      </div>
    </div>
  );
}
