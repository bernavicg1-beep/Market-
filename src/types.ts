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
  rating: number;
  reviewCount: number;
  verified: boolean;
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
  rating: number;
  reviewCount: number;
  sold: number;
  createdAt: string;
  status: 'active' | 'pending' | 'archived';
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

export interface ChatThread {
  id: string;
  productId: string;
  sellerId: string;
  buyerName: string;
  lastMessage: string;
  lastAt: string;
  unread: number;
}

export interface ChatMessage {
  id: string;
  threadId: string;
  from: 'me' | 'them';
  text: string;
  at: string;
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  at: string;
  kind: 'order' | 'chat' | 'promo' | 'system';
  read: boolean;
}

/** Data that is still mock in Part 1 — clearly flagged in the UI. */
export const DATA_SOURCE_LABEL = 'Demo data — Appwrite connection comes in Part 3–4';
