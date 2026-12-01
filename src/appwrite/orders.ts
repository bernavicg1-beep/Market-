import { APPWRITE_DATABASE_ID, Query, databases, isAppwriteConfigured } from './config';
import type {
  CancellationReason,
  Order,
  OrderItem,
  OrderStatus,
  OrderStatusChange,
  PaymentMethod,
} from '../types';

/**
 * Order documents in Appwrite.
 *
 * Column names follow scripts/appwrite-schema.mjs (`items_json`,
 * `payment_method`, `address`, `status_history_json`, `cancelled_reason`).
 * Older builds wrote `items` / `payment`, so reads accept both shapes.
 */

const ORDER_STATUSES: OrderStatus[] = [
  'pending_payment',
  'paid',
  'preparing',
  'ready_for_pickup',
  'shipped',
  'completed',
  'cancelled',
];

export type OrderDocument = Record<string, unknown> & { $id?: string; $createdAt?: string };

const asStatus = (value: unknown): OrderStatus =>
  ORDER_STATUSES.includes(value as OrderStatus) ? (value as OrderStatus) : 'pending_payment';

const asPayment = (value: unknown): PaymentMethod => (value === 'gcash' ? 'gcash' : 'cash');

function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== 'string' || value.trim() === '') return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export function toOrder(doc: OrderDocument): Order {
  const rawItems = parseJson<Array<Partial<OrderItem>>>(doc.items_json ?? doc.items, []);
  const items: OrderItem[] = Array.isArray(rawItems)
    ? rawItems.map((item) => ({
        productId: String(item.productId ?? ''),
        title: String(item.title ?? 'Item'),
        price: Number(item.price ?? 0),
        quantity: Number(item.quantity ?? 1),
        photo: String(item.photo ?? ''),
      }))
    : [];

  const history = parseJson<OrderStatusChange[]>(
    doc.status_history_json ?? doc.status_history,
    [],
  );

  return {
    id: String(doc.$id ?? ''),
    code: String(doc.code ?? `COM-${String(doc.$id ?? '').slice(-5)}`),
    items,
    subtotal: Number(doc.subtotal ?? 0),
    deliveryFee: Number(doc.delivery_fee ?? 0),
    total: Number(doc.total ?? 0),
    status: asStatus(doc.status),
    payment: asPayment(doc.payment_method ?? doc.payment),
    buyerName: String(doc.buyer_name ?? 'Buyer'),
    buyerId: doc.buyer_id ? String(doc.buyer_id) : undefined,
    sellerId: String(doc.seller_id ?? ''),
    createdAt: String(doc.$createdAt ?? new Date().toISOString()),
    pickupNote: String(doc.pickup_note ?? doc.address ?? ''),
    deliveryAddress: doc.address ? String(doc.address) : undefined,
    paymentReference: doc.payment_reference ? String(doc.payment_reference) : undefined,
    statusHistory: history && history.length > 0 ? history : undefined,
    cancellationReason: (doc.cancelled_reason ?? doc.cancellation_reason) as
      | CancellationReason
      | undefined,
    cancellationNote: doc.cancellation_note ? String(doc.cancellation_note) : undefined,
  };
}

export interface OrderScope {
  role: 'buyer' | 'seller' | 'admin';
  /** Signed-in Appwrite user id. */
  userId: string;
  /** Seller document ids owned by this user (sellers.id). */
  sellerIds?: string[];
}

/**
 * Load the orders the signed-in user is allowed to see: their own as a buyer,
 * the ones addressed to their storefronts as a seller, or everything as an
 * admin. Returns `null` when Appwrite is not configured or the read fails.
 */
export async function fetchOrders(scope: OrderScope): Promise<Order[] | null> {
  if (!isAppwriteConfigured) return null;

  const queries = [Query.orderDesc('$createdAt'), Query.limit(100)];

  if (scope.role === 'buyer') {
    queries.push(Query.equal('buyer_id', scope.userId));
  } else if (scope.role === 'seller') {
    const ids = [...new Set([scope.userId, ...(scope.sellerIds ?? [])])];
    queries.push(Query.equal('seller_id', ids));
  }

  try {
    const response = await databases.listDocuments(APPWRITE_DATABASE_ID, 'orders', queries);
    return response.documents.map((doc) => toOrder(doc as unknown as OrderDocument));
  } catch (error) {
    console.error('Could not load orders from Appwrite:', error);
    return null;
  }
}
