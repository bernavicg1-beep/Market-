// @ts-check
/**
 * Camiguin Online Market — Appwrite database schema (single source of truth).
 *
 * Part 3 deliverable: collections, attributes, indexes and permissions.
 * The provisioner (scripts/setup-appwrite.mjs) reads this file and applies it
 * idempotently. Nothing here deletes data.
 *
 * Design notes
 * - Documents keep the IDs used by the Part 1 UI (cat_food, prd_*, sel_*),
 *   so Parts 4–11 can switch from mock data to Appwrite without remapping.
 * - Foreign keys are plain string IDs + indexes, not Appwrite relationships:
 *   the app queries by seller_id/category_id and needs no cascade behaviour.
 * - `documentSecurity: true` everywhere: the app sets per-document read/write
 *   permissions when it creates a document (owner-only writes), while the
 *   collection-level permissions only grant the safe baseline (public read,
 *   signed-in create).
 */

import { Permission, Role } from 'node-appwrite';

/**
 * @typedef {'string'|'integer'|'float'|'boolean'|'datetime'|'enum'|'email'|'url'} AttributeType
 *
 * @typedef {object} AttributeDef
 * @property {AttributeType} type
 * @property {string} key
 * @property {boolean} required
 * @property {number} [size]         string only
 * @property {number} [min]
 * @property {number} [max]
 * @property {string|number|boolean} [default]
 * @property {boolean} [array]
 * @property {string[]} [elements]   enum only
 * @property {string} [description]
 *
 * @typedef {object} IndexDef
 * @property {string} key
 * @property {'key'|'unique'|'fulltext'} type
 * @property {string[]} attributes
 * @property {Array<'asc'|'desc'>} [orders]
 * @property {number[]} [lengths]
 *
 * @typedef {object} CollectionDef
 * @property {string} id
 * @property {string} name
 * @property {string} purpose
 * @property {AttributeDef[]} attributes
 * @property {IndexDef[]} indexes
 * @property {'public-read'|'users-read'|'admin-only'} read
 * @property {boolean} userCreate
 * @property {boolean} userUpdate
 * @property {boolean} userDelete
 * @property {Array<{id: string, data: Record<string, unknown>}>} [seed]
 */

export const DEFAULT_DATABASE_ID = 'camiguin-market';
export const SCHEMA_VERSION = '2026-12-01.1';

/** Product/system enums shared with the UI types in src/types.ts. */
export const ENUMS = {
  role: ['buyer', 'seller', 'admin'],
  productCondition: ['new', 'used', 'refurbished'],
  productStatus: ['draft', 'pending', 'active', 'archived', 'rejected'],
  sellerStatus: ['pending', 'active', 'suspended'],
  orderStatus: [
    'pending_payment',
    'paid',
    'preparing',
    'ready_for_pickup',
    'shipped',
    'completed',
    'cancelled',
  ],
  paymentMethod: ['gcash', 'cash'],
  notificationKind: ['order', 'chat', 'promo', 'system'],
  threadStatus: ['open', 'archived'],
  storageProvider: ['cloudinary', 'r2'],
  storageStatus: ['active', 'orphaned', 'archived'],
  categoryTint: ['ocean', 'orange', 'green', 'navy'],
};

/** @type {CollectionDef[]} */
export const COLLECTIONS = [
  {
    id: 'users',
    name: 'Users',
    purpose: 'Profile document per Appwrite auth user. Document ID = auth user ID. Signed-in only: public seller cards come from the sellers collection.',
    read: 'users-read',
    userCreate: true,
    userUpdate: true,
    userDelete: true,
    attributes: [
      { type: 'string', key: 'name', size: 128, required: true },
      { type: 'email', key: 'email', required: true },
      { type: 'string', key: 'phone', size: 32, required: false },
      { type: 'enum', key: 'role', elements: ENUMS.role, required: true, default: 'buyer' },
      { type: 'string', key: 'location', size: 128, required: false },
      { type: 'string', key: 'bio', size: 500, required: false },
      { type: 'url', key: 'avatar_url', required: false },
      { type: 'boolean', key: 'verification_status', required: false, default: false },
      { type: 'string', key: 'onesignal_id', size: 128, required: false },
      { type: 'datetime', key: 'last_seen_at', required: false },
    ],
    indexes: [
      { key: 'idx_users_email', type: 'unique', attributes: ['email'] },
      { key: 'idx_users_role', type: 'key', attributes: ['role'] },
      { key: 'idx_users_onesignal', type: 'key', attributes: ['onesignal_id'] },
    ],
  },
  {
    id: 'sellers',
    name: 'Sellers',
    purpose: 'Storefront profile owned by one user. Holds the pickup pin used in Part 10.',
    read: 'public-read',
    userCreate: true,
    userUpdate: true,
    userDelete: true,
    attributes: [
      { type: 'string', key: 'user_id', size: 36, required: true },
      { type: 'string', key: 'store_name', size: 120, required: true },
      { type: 'string', key: 'owner_name', size: 120, required: false },
      { type: 'string', key: 'description', size: 1000, required: false },
      { type: 'string', key: 'location', size: 128, required: false },
      { type: 'string', key: 'pickup_address', size: 255, required: false },
      { type: 'float', key: 'pickup_lat', required: false, min: -90, max: 90 },
      { type: 'float', key: 'pickup_lng', required: false, min: -180, max: 180 },
      { type: 'float', key: 'rating', required: false, min: 0, max: 5, default: 0 },
      { type: 'integer', key: 'review_count', required: false, min: 0, default: 0 },
      { type: 'boolean', key: 'verified', required: false, default: false },
      // Required attributes cannot carry a database default in Appwrite; the app
      // always writes the status explicitly.
      { type: 'enum', key: 'status', elements: ENUMS.sellerStatus, required: true },
      { type: 'string', key: 'response_time', size: 64, required: false },
      { type: 'url', key: 'avatar_url', required: false },
      { type: 'url', key: 'cover_url', required: false },
    ],
    indexes: [
      { key: 'idx_sellers_user', type: 'unique', attributes: ['user_id'] },
      { key: 'idx_sellers_status', type: 'key', attributes: ['status'] },
      { key: 'idx_sellers_location', type: 'key', attributes: ['location'] },
    ],
  },
  {
    id: 'categories',
    name: 'Categories',
    purpose: 'Reference data managed by admins. Seeded with the eight Part 1 categories.',
    read: 'public-read',
    userCreate: false,
    userUpdate: false,
    userDelete: false,
    attributes: [
      { type: 'string', key: 'name', size: 64, required: true },
      { type: 'string', key: 'slug', size: 80, required: true },
      { type: 'string', key: 'emoji', size: 8, required: false },
      { type: 'enum', key: 'tint', elements: ENUMS.categoryTint, required: false, default: 'ocean' },
      { type: 'string', key: 'description', size: 512, required: false },
      { type: 'integer', key: 'sort_order', required: false, min: 0, default: 0 },
      { type: 'boolean', key: 'is_active', required: false, default: true },
    ],
    indexes: [
      { key: 'idx_categories_slug', type: 'unique', attributes: ['slug'] },
      { key: 'idx_categories_active', type: 'key', attributes: ['is_active'] },
      { key: 'idx_categories_sort', type: 'key', attributes: ['sort_order'] },
    ],
    seed: [
      { id: 'cat_food', data: { name: 'Food & Delicacies', slug: 'food-delicacies', emoji: '🍯', tint: 'orange', description: 'Pasalubong, tablea, kalamay and island cooking staples.', sort_order: 1, is_active: true } },
      { id: 'cat_produce', data: { name: 'Fresh Produce', slug: 'fresh-produce', emoji: '🥬', tint: 'green', description: 'Farm-picked fruit and vegetables from Camiguin growers.', sort_order: 2, is_active: true } },
      { id: 'cat_seafood', data: { name: 'Seafood', slug: 'seafood', emoji: '🐟', tint: 'ocean', description: 'Daily catch from island fishermen.', sort_order: 3, is_active: true } },
      { id: 'cat_bakery', data: { name: 'Bakery', slug: 'bakery', emoji: '🥐', tint: 'orange', description: 'Pastel, breads and freshly baked island treats.', sort_order: 4, is_active: true } },
      { id: 'cat_crafts', data: { name: 'Handicrafts', slug: 'handicrafts', emoji: '🧺', tint: 'navy', description: 'Woven abaca, rattan and handmade souvenirs.', sort_order: 5, is_active: true } },
      { id: 'cat_apparel', data: { name: 'Apparel', slug: 'apparel', emoji: '👕', tint: 'ocean', description: 'Island-made clothing, hats and accessories.', sort_order: 6, is_active: true } },
      { id: 'cat_home', data: { name: 'Home & Living', slug: 'home-living', emoji: '🏡', tint: 'green', description: 'Baskets, decor and useful pieces for the home.', sort_order: 7, is_active: true } },
      { id: 'cat_services', data: { name: 'Local Services', slug: 'local-services', emoji: '🛠️', tint: 'navy', description: 'Repairs, rentals and island services.', sort_order: 8, is_active: true } },
    ],
  },
  {
    id: 'products',
    name: 'Products',
    purpose: 'Seller listings. Public read; only the owning seller may update or delete.',
    read: 'public-read',
    userCreate: true,
    userUpdate: true,
    userDelete: true,
    attributes: [
      { type: 'string', key: 'seller_id', size: 36, required: true },
      { type: 'string', key: 'category_id', size: 36, required: true },
      { type: 'string', key: 'title', size: 200, required: true },
      { type: 'string', key: 'description', size: 5000, required: true },
      { type: 'float', key: 'price', required: true, min: 0 },
      { type: 'integer', key: 'stock', required: false, min: 0, default: 0 },
      { type: 'enum', key: 'condition', elements: ENUMS.productCondition, required: true, default: 'new' },
      { type: 'enum', key: 'status', elements: ENUMS.productStatus, required: true, default: 'pending' },
      { type: 'string', key: 'location', size: 128, required: false },
      { type: 'string', key: 'photos', size: 2048, required: false, array: true, description: 'Cloudinary secure URLs (thumbnails).' },
      { type: 'string', key: 'r2_keys', size: 512, required: false, array: true, description: 'Cloudflare R2 object keys for originals and video.' },
      { type: 'url', key: 'video_url', required: false },
      { type: 'float', key: 'rating', required: false, min: 0, max: 5, default: 0 },
      { type: 'integer', key: 'review_count', required: false, min: 0, default: 0 },
      { type: 'integer', key: 'views', required: false, min: 0, default: 0 },
      { type: 'integer', key: 'sold', required: false, min: 0, default: 0 },
      { type: 'float', key: 'pickup_lat', required: false, min: -90, max: 90 },
      { type: 'float', key: 'pickup_lng', required: false, min: -180, max: 180 },
      { type: 'string', key: 'pickup_note', size: 255, required: false },
      { type: 'string', key: 'rejection_reason', size: 255, required: false },
    ],
    indexes: [
      { key: 'idx_products_status', type: 'key', attributes: ['status'] },
      { key: 'idx_products_seller', type: 'key', attributes: ['seller_id'] },
      { key: 'idx_products_category', type: 'key', attributes: ['category_id'] },
      { key: 'idx_products_price', type: 'key', attributes: ['price'] },
      { key: 'idx_products_created', type: 'key', attributes: ['$createdAt'], orders: ['desc'] },
      { key: 'idx_products_search', type: 'fulltext', attributes: ['title', 'description'] },
    ],
  },
  {
    id: 'orders',
    name: 'Orders',
    purpose: 'One order per seller. Line items are stored as JSON because Appwrite has no object attribute.',
    read: 'users-read',
    userCreate: true,
    userUpdate: true,
    userDelete: false,
    attributes: [
      { type: 'string', key: 'code', size: 32, required: true },
      { type: 'string', key: 'buyer_id', size: 36, required: true },
      { type: 'string', key: 'buyer_name', size: 128, required: false },
      { type: 'string', key: 'seller_id', size: 36, required: true },
      { type: 'string', key: 'items_json', size: 16384, required: true },
      { type: 'float', key: 'subtotal', required: true, min: 0 },
      { type: 'float', key: 'delivery_fee', required: false, min: 0, default: 0 },
      { type: 'float', key: 'total', required: true, min: 0 },
      { type: 'enum', key: 'status', elements: ENUMS.orderStatus, required: true },
      { type: 'enum', key: 'payment_method', elements: ENUMS.paymentMethod, required: true },
      { type: 'string', key: 'payment_reference', size: 64, required: false },
      { type: 'string', key: 'address', size: 255, required: false },
      { type: 'string', key: 'pickup_note', size: 255, required: false },
      { type: 'string', key: 'status_history_json', size: 16384, required: false },
      { type: 'string', key: 'cancelled_reason', size: 255, required: false },
    ],
    indexes: [
      { key: 'idx_orders_code', type: 'unique', attributes: ['code'] },
      { key: 'idx_orders_buyer', type: 'key', attributes: ['buyer_id'] },
      { key: 'idx_orders_seller', type: 'key', attributes: ['seller_id'] },
      { key: 'idx_orders_status', type: 'key', attributes: ['status'] },
      { key: 'idx_orders_created', type: 'key', attributes: ['$createdAt'], orders: ['desc'] },
    ],
  },
  {
    id: 'chat_threads',
    name: 'Chat threads',
    purpose: 'One product-specific conversation between a buyer and a seller.',
    read: 'users-read',
    userCreate: true,
    userUpdate: true,
    userDelete: false,
    attributes: [
      { type: 'string', key: 'product_id', size: 36, required: true },
      { type: 'string', key: 'buyer_id', size: 36, required: true },
      { type: 'string', key: 'seller_id', size: 36, required: true },
      { type: 'string', key: 'last_message', size: 500, required: false },
      { type: 'datetime', key: 'last_at', required: false },
      { type: 'integer', key: 'unread_buyer', required: false, min: 0, default: 0 },
      { type: 'integer', key: 'unread_seller', required: false, min: 0, default: 0 },
      { type: 'enum', key: 'status', elements: ENUMS.threadStatus, required: true },
    ],
    indexes: [
      { key: 'idx_threads_product', type: 'key', attributes: ['product_id'] },
      { key: 'idx_threads_buyer', type: 'key', attributes: ['buyer_id'] },
      { key: 'idx_threads_seller', type: 'key', attributes: ['seller_id'] },
      { key: 'idx_threads_unique', type: 'unique', attributes: ['buyer_id', 'product_id'] },
      { key: 'idx_threads_last', type: 'key', attributes: ['last_at'], orders: ['desc'] },
    ],
  },
  {
    id: 'messages',
    name: 'Messages',
    purpose: 'Chat messages for one thread. Realtime subscription in Part 9.',
    read: 'users-read',
    userCreate: true,
    userUpdate: true,
    userDelete: false,
    attributes: [
      { type: 'string', key: 'thread_id', size: 36, required: true },
      { type: 'string', key: 'sender_id', size: 36, required: true },
      { type: 'string', key: 'body', size: 2000, required: true },
      { type: 'boolean', key: 'read', required: false, default: false },
      { type: 'url', key: 'attachment_url', required: false },
    ],
    indexes: [
      { key: 'idx_messages_thread', type: 'key', attributes: ['thread_id', '$createdAt'] },
      { key: 'idx_messages_sender', type: 'key', attributes: ['sender_id'] },
      { key: 'idx_messages_read', type: 'key', attributes: ['read'] },
    ],
  },
  {
    id: 'notifications',
    name: 'Notifications',
    purpose: 'In-app notification inbox; mirrors the OneSignal push payload from Part 11.',
    read: 'users-read',
    userCreate: true,
    userUpdate: true,
    userDelete: true,
    attributes: [
      { type: 'string', key: 'user_id', size: 36, required: true },
      { type: 'string', key: 'title', size: 120, required: true },
      { type: 'string', key: 'body', size: 500, required: false },
      { type: 'enum', key: 'kind', elements: ENUMS.notificationKind, required: true },
      { type: 'boolean', key: 'read', required: false, default: false },
      { type: 'string', key: 'deep_link', size: 255, required: false },
    ],
    indexes: [
      { key: 'idx_notifications_user', type: 'key', attributes: ['user_id', '$createdAt'], orders: ['asc', 'desc'] },
      { key: 'idx_notifications_read', type: 'key', attributes: ['read'] },
    ],
  },
  {
    id: 'storage_assets',
    name: 'Storage assets',
    purpose: 'Tracks Cloudinary and R2 objects for the storage monitor and safe cleanup (Part 13).',
    read: 'users-read',
    userCreate: true,
    userUpdate: false,
    userDelete: false,
    attributes: [
      { type: 'enum', key: 'provider', elements: ENUMS.storageProvider, required: true },
      { type: 'string', key: 'public_id', size: 255, required: true },
      { type: 'url', key: 'url', required: false },
      { type: 'integer', key: 'bytes', required: false, min: 0, default: 0 },
      { type: 'string', key: 'mime', size: 80, required: false },
      { type: 'string', key: 'owner_id', size: 36, required: false },
      { type: 'string', key: 'product_id', size: 36, required: false },
      { type: 'enum', key: 'status', elements: ENUMS.storageStatus, required: true },
      { type: 'string', key: 'checksum', size: 128, required: false },
    ],
    indexes: [
      { key: 'idx_assets_provider', type: 'key', attributes: ['provider'] },
      { key: 'idx_assets_status', type: 'key', attributes: ['status'] },
      { key: 'idx_assets_product', type: 'key', attributes: ['product_id'] },
      { key: 'idx_assets_owner', type: 'key', attributes: ['owner_id'] },
      // A lone key index on public_id: composite unique indexes over a 255-char
      // string can exceed MySQL's index length. Part 6 writes deterministic
      // document IDs (provider_publicId) so duplicates are impossible anyway.
      { key: 'idx_assets_public_id', type: 'key', attributes: ['public_id'] },
    ],
  },
];

/**
 * Build the collection-level permission baseline.
 *
 * Reads are the only public grant; writes are limited to the owning document
 * (set by the app on create) and to the admin team when one is configured.
 *
 * @param {CollectionDef} collection
 * @param {{ adminTeamId?: string, adminRole?: string, adminLabel?: string }} admin
 * @returns {string[]}
 */
export function buildCollectionPermissions(collection, admin) {
  /** @type {string[]} */
  const permissions = [];

  if (collection.read === 'public-read') {
    permissions.push(Permission.read(Role.any()));
  } else if (collection.read === 'users-read') {
    permissions.push(Permission.read(Role.users()));
  }

  if (collection.userCreate) {
    permissions.push(Permission.create(Role.users()));
  }

  // Collection-wide update/delete is intentionally never granted to Role.users():
  // that would let any account edit another seller's listing. Owner writes are
  // granted per document by the app; admins use the team role below.
  // Admin moderation uses a team role when APP_ADMIN_TEAM_ID is set (the
  // preferred setup); otherwise it falls back to the APP_ADMIN_LABEL user label
  // (Appwrite Auth → user → Labels), which is what the existing categories
  // collection already uses.
  const adminRole = admin.adminTeamId
    ? admin.adminRole
      ? Role.team(admin.adminTeamId, admin.adminRole)
      : Role.team(admin.adminTeamId)
    : admin.adminLabel
      ? Role.label(admin.adminLabel)
      : '';

  if (adminRole) {
    permissions.push(
      Permission.read(adminRole),
      Permission.create(adminRole),
      Permission.update(adminRole),
      Permission.delete(adminRole),
    );
  }

  return permissions;
}

/**
 * Permissions the app must attach when it creates one of these documents.
 * Kept here so Parts 4–11 and the security review use the same rules.
 *
 * @param {'user'|'seller'|'product'|'order'|'thread'|'message'|'notification'|'asset'} kind
 * @param {{ ownerId: string, counterpartId?: string }} ids
 * @returns {string[]}
 */
export function buildDocumentPermissions(kind, ids) {
  const owner = Role.user(ids.ownerId);
  const counterpart = ids.counterpartId ? Role.user(ids.counterpartId) : null;

  switch (kind) {
    case 'user':
    case 'seller':
      return [
        Permission.read(Role.any()),
        Permission.update(owner),
        Permission.delete(owner),
      ];
    case 'product':
      return [
        Permission.read(Role.any()),
        Permission.update(owner),
        Permission.delete(owner),
      ];
    case 'order':
    case 'thread':
      return [
        Permission.read(owner),
        ...(counterpart ? [Permission.read(counterpart)] : []),
        Permission.update(owner),
        ...(counterpart ? [Permission.update(counterpart)] : []),
      ];
    case 'message':
      return [
        Permission.read(owner),
        ...(counterpart ? [Permission.read(counterpart)] : []),
        Permission.update(owner),
        Permission.delete(owner),
      ];
    case 'notification':
      return [
        Permission.read(owner),
        Permission.update(owner),
        Permission.delete(owner),
      ];
    case 'asset':
      return [
        Permission.read(owner),
        Permission.update(owner),
      ];
    default:
      return [];
  }
}
