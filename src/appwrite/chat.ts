import { isAppwriteConfigured, databases, realtime, ID, Query } from './config';
import { APPWRITE_DATABASE_ID } from './config';
import type { RealtimeResponseEvent } from 'appwrite';
import type { ChatMessage, ChatThread, MessageStatus } from '../types';
import { toChatThreadId, toMessageId, toUserId } from '../types';

const DATABASE_ID = APPWRITE_DATABASE_ID;
const THREADS_COLLECTION = 'threads';
const MESSAGES_COLLECTION = 'messages';

/** Convert an Appwrite message document to our ChatMessage type. */
export function toChatMessage(doc: Record<string, any>): ChatMessage {
  // Check if this is an order card message (has order_id set)
  if (doc.order_id) {
    return {
      id: toMessageId(doc.$id),
      threadId: toChatThreadId(doc.thread_id),
      from: doc.sender_id === (doc._currentUserId ?? '') ? 'me' : 'them',
      content: {
        kind: 'order_card' as const,
        orderId: doc.order_id ?? '',
        orderCode: doc.order_code ?? '',
        status: doc.status ?? '',
        total: doc.total ?? 0,
        items: doc.items ?? [],
      },
      at: new Date(doc.$createdAt).toLocaleTimeString('en-PH', {
        hour: 'numeric',
        minute: '2-digit',
      }),
      status: (doc.read ? 'read' : 'delivered') as MessageStatus,
      senderId: toUserId(doc.sender_id),
      orderId: doc.order_id,
      orderCode: doc.order_code,
    };
  }

  const content = doc.attachment_url
    ? { kind: 'image' as const, url: doc.attachment_url, alt: 'Image' }
    : { kind: 'text' as const, text: doc.body ?? '' };

  return {
    id: toMessageId(doc.$id),
    threadId: toChatThreadId(doc.thread_id),
    from: doc.sender_id === (doc._currentUserId ?? '') ? 'me' : 'them',
    content,
    at: new Date(doc.$createdAt).toLocaleTimeString('en-PH', {
      hour: 'numeric',
      minute: '2-digit',
    }),
    status: (doc.read ? 'read' : 'delivered') as MessageStatus,
    senderId: toUserId(doc.sender_id),
  };
}

/** Convert an Appwrite thread document to our ChatThread type. */
export function toChatThread(doc: Record<string, any>): ChatThread {
  return {
    id: toChatThreadId(doc.$id),
    productId: doc.product_id,
    sellerId: doc.seller_id,
    buyerName: doc.buyer_name ?? 'Buyer',
    buyerId: doc.buyer_id ? toUserId(doc.buyer_id) : undefined,
    sellerUserId: doc.seller_user_id ? toUserId(doc.seller_user_id) : undefined,
    lastMessage: doc.last_message ?? '',
    lastAt: doc.last_at
      ? new Date(doc.last_at).toLocaleTimeString('en-PH', {
          hour: 'numeric',
          minute: '2-digit',
        })
      : '',
    unread: doc.unread_buyer ?? 0,
    typingParticipant: undefined,
  };
}

/** Subscribe to new messages in a thread. */
export function subscribeToThreadMessages(
  threadId: string,
  onMessage: (msg: ChatMessage) => void,
  onError?: (error: Error) => void,
): { unsubscribe: () => void } {
  if (!isAppwriteConfigured) {
    return { unsubscribe: () => {} };
  }

  const channel = `databases.${DATABASE_ID}.collections.${MESSAGES_COLLECTION}.documents`;
  const subscription = realtime.subscribe(channel, (event: RealtimeResponseEvent<any>) => {
    try {
      if (event.payload?.thread_id === threadId) {
        const msg = toChatMessage(event.payload);
        onMessage(msg);
      }
    } catch (err) {
      onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  });

  return {
    unsubscribe: () => {
      void subscription.then((s) => s.unsubscribe());
    },
  };
}

/** Subscribe to thread updates (unread counts, typing, etc.). */
export function subscribeToThreads(
  userId: string,
  onThreadUpdate: (thread: ChatThread) => void,
  onError?: (error: Error) => void,
): { unsubscribe: () => void } {
  if (!isAppwriteConfigured) {
    return { unsubscribe: () => {} };
  }

  const channel = `databases.${DATABASE_ID}.collections.${THREADS_COLLECTION}.documents`;
  const subscription = realtime.subscribe(channel, (event: RealtimeResponseEvent<any>) => {
    try {
      if (event.payload?.buyer_id === userId || event.payload?.seller_user_id === userId) {
        const thread = toChatThread(event.payload);
        onThreadUpdate(thread);
      }
    } catch (err) {
      onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  });

  return {
    unsubscribe: () => {
      void subscription.then((s) => s.unsubscribe());
    },
  };
}

/** Send a message to Appwrite. */
export async function sendAppwriteMessage(
  threadId: string,
  senderId: string,
  body: string,
  attachmentUrl?: string,
  orderId?: string,
  orderCode?: string,
  status?: string,
  total?: number,
  items?: { title: string; quantity: number; price: number }[],
): Promise<string> {
  if (!isAppwriteConfigured) {
    return `msg_${Date.now()}`;
  }

  const doc = await databases.createDocument(DATABASE_ID, MESSAGES_COLLECTION, ID.unique(), {
    thread_id: threadId,
    sender_id: senderId,
    body,
    read: false,
    attachment_url: attachmentUrl ?? null,
    // Order fields
    order_id: orderId ?? null,
    order_code: orderCode ?? null,
    status: status ?? null,
    total: total ?? 0,
    items: items ?? null,
  });

  // Update thread's last message
  await databases.updateDocument(DATABASE_ID, THREADS_COLLECTION, threadId, {
    last_message: body.slice(0, 500),
    last_at: new Date().toISOString(),
  });

  return doc.$id;
}

/** Mark messages as read. */
export async function markMessagesRead(threadId: string, userId: string): Promise<void> {
  if (!isAppwriteConfigured) return;

  const msgs = await databases.listDocuments(DATABASE_ID, MESSAGES_COLLECTION, [
    Query.equal('thread_id', threadId),
    Query.equal('read', false),
  ]);

  for (const msg of msgs.documents) {
    if (msg.sender_id !== userId) {
      await databases.updateDocument(DATABASE_ID, MESSAGES_COLLECTION, msg.$id, {
        read: true,
      });
    }
  }
}

/** Set typing indicator on a thread. */
export async function setThreadTyping(threadId: string, _userId: string, _isTyping: boolean): Promise<void> {
  if (!isAppwriteConfigured) return;

  // Store typing state as a transient field or broadcast via realtime
  // For now, we use the thread document's last_message update to trigger realtime
  // A dedicated typing collection would be better for production
  try {
    await databases.updateDocument(DATABASE_ID, THREADS_COLLECTION, threadId, {
      // Typing state is ephemeral; in production use a separate collection
      // or Appwrite Realtime presence API
    });
  } catch {
    // Typing indicators are best-effort
  }
}