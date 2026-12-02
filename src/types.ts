/**
 * Domain types for Camiguin Online Market (COM).
 *
 * These mirror the Appwrite collections that Parts 3–4 will create, so the UI
 * can switch from mock data to Appwrite documents without changing screens.
 */

export type Role = 'buyer' | 'seller' | 'admin';

export type ProductCondition = 'new' | 'used' | 'refurbished';

export type OrderStatus =
  | 'pending_payment'
  | 'paid'
  | 'preparing'
  | 'ready_for_pickup'
  | 'shipped'
  | 'completed'
  | 'cancelled';

export type PaymentMethod = 'gcash' | 'cash';

export type CancellationReason =
  | 'changed_mind'
  | 'found_better_price'
  | 'seller_unresponsive'
  | 'duplicate_order'
  | 'other';

export interface OrderStatusChange {
  status: OrderStatus;
  at: string;
  by?: string; // userId or role
  note?: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: Role;
  location: string;
  joinedAt: string;
  verified: boolean;
  mfaEnabled?: boolean;
}

export interface Category {
  id: string;
  name: string;
  emoji: string;
  /** Tailwind-free tint token used by the UI. */
  tint: 'ocean' | 'orange' | 'green' | 'navy';
}

export interface Seller {
  id: string;
  userId: string;
  storeName: string;
  ownerName: string;
  description: string;
  location: string;
  barangay?: string;
  rating: number;
  reviewCount: number;
  verified: boolean;
  status: 'pending' | 'active' | 'suspended';
  joinedAt: string;
  responseTime: string;
}

export interface Product {
  id: string;
  title: string;
  description: string;
  price: number;
  categoryId: string;
  sellerId: string;
  photos: string[];
  condition: ProductCondition;
  stock: number;
  location: string;
  barangay?: string;
  rating: number;
  reviewCount: number;
  sold: number;
  createdAt: string;
  status: 'active' | 'pending' | 'archived';
  flagged?: boolean;
}

export interface Review {
  id: string;
  productId: string;
  userId: string;
  userName: string;
  rating: number;
  title?: string;
  body?: string;
  createdAt: string;
}

export interface CartLine {
  productId: string;
  quantity: number;
}

export interface OrderItem {
  productId: string;
  title: string;
  price: number;
  quantity: number;
  photo: string;
}

export interface Order {
  id: string;
  code: string;
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  status: OrderStatus;
  payment: PaymentMethod;
  buyerName: string;
  buyerId?: string;
  sellerId: string;
  createdAt: string;
  pickupNote: string;
  /** Chronological status change history (optional for mock data). */
  statusHistory?: OrderStatusChange[];
  /** Set when the order was cancelled. */
  cancellationReason?: CancellationReason;
  /** Buyer-provided note when cancelling. */
  cancellationNote?: string;
  /** Payment reference number (GCash). */
  paymentReference?: string;
  /** Delivery address (distinct from pickupNote). */
  deliveryAddress?: string;
}

/* ------------------------------------------------------------------ */
/* Chat & Realtime Types (Appwrite Realtime)                               */
/* ------------------------------------------------------------------ */

/** Branded type for chat thread IDs — prevents mixing with other IDs. */
type Brand<T, B extends string> = T & { readonly __brand: B };
export type ChatThreadId = Brand<string, 'ChatThreadId'>;
export type MessageId = Brand<string, 'MessageId'>;
export type UserId = Brand<string, 'UserId'>;

/** Branded type constructors. */
export const toChatThreadId = (id: string): ChatThreadId => id as ChatThreadId;
export const toMessageId = (id: string): MessageId => id as MessageId;
export const toUserId = (id: string): UserId => id as UserId;

/** Chat message delivery/read status. */
export type MessageStatus = 'sending' | 'sent' | 'delivered' | 'read' | 'failed';

/** Message content type — discriminated union. */
export type ChatMessageContent =
  | { kind: 'text'; text: string }
  | { kind: 'image'; url: string; alt?: string; width?: number; height?: number }
  | { kind: 'typing'; isTyping: boolean }
  | { kind: 'read_receipt'; messageId: string; readAt: string }
  | { kind: 'order_card'; orderId: string; orderCode: string; status: string; total: number; items: { title: string; quantity: number; price: number }[] };

/** Discriminated union for chat messages with branded IDs. */
export interface ChatMessage {
  id: MessageId;
  threadId: ChatThreadId;
  from: 'me' | 'them';
  content: ChatMessageContent;
  at: string;
  status: MessageStatus;
  /** Optional sender ID for realtime sync. */
  senderId?: UserId;
  /** Optional order reference — when this chat is linked to an order */
  orderId?: string;
  orderCode?: string;
}

/** Chat thread with realtime metadata. */
export interface ChatThread {
  id: ChatThreadId;
  productId: string;
  sellerId: string;
  buyerName: string;
  buyerId?: UserId;
  sellerUserId?: UserId;
  lastMessage: string;
  lastAt: string;
  unread: number;
  /** Typing state for the other participant. */
  typingParticipant?: string;
  /** Last read message ID by the current user. */
  lastReadMessageId?: MessageId;
}

/** Chat event types for Appwrite Realtime. */
export type ChatEventType =
  | 'message_created'
  | 'message_updated'
  | 'typing_started'
  | 'typing_stopped'
  | 'read_receipt'
  | 'thread_created';

/** Payload for chat realtime events. */
export interface ChatRealtimeEvent {
  type: ChatEventType;
  threadId: ChatThreadId;
  payload: ChatMessage | ChatThread | { userId: string; isTyping: boolean };
  timestamp: string;
}

/** Type guards for message content discrimination. */
export function isTextMessage(msg: ChatMessage): msg is ChatMessage & { content: { kind: 'text'; text: string } } {
  return msg.content.kind === 'text';
}

export function isImageMessage(msg: ChatMessage): msg is ChatMessage & { content: { kind: 'image'; url: string } } {
  return msg.content.kind === 'image';
}

export function isOrderCardMessage(msg: ChatMessage): msg is ChatMessage & { content: { kind: 'order_card'; orderId: string; orderCode: string; status: string; total: number; items: { title: string; quantity: number; price: number }[] } } {
  return msg.content.kind === 'order_card';
}

export function isTypingEvent(msg: ChatMessage): msg is ChatMessage & { content: { kind: 'typing'; isTyping: boolean } } {
  return msg.content.kind === 'typing';
}

export function isReadReceipt(msg: ChatMessage): msg is ChatMessage & { content: { kind: 'read_receipt'; messageId: string; readAt: string } } {
  return msg.content.kind === 'read_receipt';
}

/** Extract text from any message content type. */
export function getMessageText(msg: ChatMessage): string {
  switch (msg.content.kind) {
    case 'text':
      return msg.content.text;
    case 'image':
      return msg.content.alt ?? '[Image]';
    case 'typing':
      return msg.content.isTyping ? 'typing...' : '';
    case 'read_receipt':
      return '[Read receipt]';
    case 'order_card':
      return `Order ${msg.content.orderCode}`;
    default: {
      const _exhaustive: never = msg.content;
      throw new Error(`Unhandled message content: ${_exhaustive}`);
    }
  }
}

/** Deep readonly utility for immutable chat state. */
export type DeepReadonly<T> = {
  readonly [K in keyof T]: T[K] extends object ? DeepReadonly<T[K]> : T[K];
};

/** Chat state snapshot for realtime sync. */
export type ChatStateSnapshot = DeepReadonly<{
  threads: ChatThread[];
  messages: ChatMessage[];
  typingStates: Record<string, boolean>;
}>;

export interface AppNotification {
  id: string;
  title?: string;
  body?: string;
  at: string;
  kind: 'order' | 'chat' | 'promo' | 'system';
  read: boolean;
}

/** Data that is still mock in Part 1 — clearly flagged in the UI. */
export const DATA_SOURCE_LABEL = 'Demo data — Appwrite connection comes in Part 3–4';
