import { databases, isAppwriteConfigured, Query } from './config';
import { PLACEHOLDER_PRODUCT_PHOTO } from '../lib/media';
import type { Category, Product, Seller } from '../types';

export const APPWRITE_DATABASE_ID = 'camiguin-market';

interface AppwriteDocument {
  $id: string;
  $createdAt: string;
  $updatedAt: string;
  [key: string]: unknown;
}

interface CategoryDocument extends AppwriteDocument {
  name: string;
  slug?: string;
  emoji?: string;
  tint?: Category['tint'];
  description?: string;
  sort_order?: number;
  is_active?: boolean;
}

export interface SellerDocument extends AppwriteDocument {
  user_id: string;
  store_name: string;
  owner_name?: string;
  description?: string;
  location?: string;
  barangay?: string;
  pickup_address?: string;
  pickup_lat?: number;
  pickup_lng?: number;
  rating?: number;
  review_count?: number;
  verified?: boolean;
  status?: string;
  response_time?: string;
  avatar_url?: string;
  cover_url?: string;
}

export interface ProductDocument extends AppwriteDocument {
  seller_id: string;
  category_id: string;
  title: string;
  description: string;
  price: number;
  stock?: number;
      condition?: Product['condition'];
    status?: Product['status'];
    flagged?: boolean;
    location?: string;
    barangay?: string;
    photos?: string[];

  rating?: number;
  review_count?: number;
  sold?: number;
  pickup_lat?: number;
  pickup_lng?: number;
  pickup_note?: string;
}

export interface Catalog {
  categories: Category[];
  sellers: Seller[];
  products: Product[];
}

const TINTS = new Set<Category['tint']>(['ocean', 'orange', 'green', 'navy']);

export function toCategory(doc: CategoryDocument): Category {
  const tint = TINTS.has(doc.tint as Category['tint'])
    ? (doc.tint as Category['tint'])
    : 'ocean';
  return {
    id: doc.$id,
    name: doc.name ?? '',
    emoji: doc.emoji ?? '🛍️',
    tint,
  };
}

export function toSeller(doc: SellerDocument): Seller {
  return {
    id: doc.$id,
    userId: doc.user_id ?? '',
    storeName: doc.store_name ?? '',
    ownerName: doc.owner_name ?? '',
    description: doc.description ?? '',
    location: doc.location ?? '',
    barangay: doc.barangay ?? '',
    rating: typeof doc.rating === 'number' ? doc.rating : 0,
    reviewCount: typeof doc.review_count === 'number' ? doc.review_count : 0,
    verified: Boolean(doc.verified),
    status: (doc.status ?? 'pending') as 'active' | 'pending' | 'suspended',
    joinedAt: doc.$createdAt?.slice(0, 10) ?? new Date().toISOString().slice(0, 10),
    responseTime: doc.response_time ?? 'Replies in ~1 hr',
  };
}

export function toProduct(doc: ProductDocument): Product {
  return {
    id: doc.$id,
    title: doc.title ?? '',
    description: doc.description ?? '',
    price: typeof doc.price === 'number' ? doc.price : 0,
    categoryId: doc.category_id ?? '',
    sellerId: doc.seller_id ?? '',
    photos: Array.isArray(doc.photos) && doc.photos.length > 0 ? doc.photos : [PLACEHOLDER_PRODUCT_PHOTO],
    condition: (doc.condition as Product['condition']) ?? 'new',
    stock: typeof doc.stock === 'number' ? doc.stock : 0,
    flagged: Boolean(doc.flagged),
    location: doc.location ?? '',
    barangay: doc.barangay ?? '',
    rating: typeof doc.rating === 'number' ? doc.rating : 0,
    reviewCount: typeof doc.review_count === 'number' ? doc.review_count : 0,
    sold: typeof doc.sold === 'number' ? doc.sold : 0,
    createdAt: doc.$createdAt ?? new Date().toISOString(),
    status: (doc.status as Product['status']) ?? 'active',
  };
}

/**
 * Load the public catalog from Appwrite.
 *
 * Returns `null` when Appwrite is not configured or the read fails so the
 * caller can keep its bundled mock data. Individual collections that fail to
 * read are simply omitted (their slot stays empty) rather than aborting.
 */
export async function fetchCatalog(): Promise<Catalog | null> {
  if (!isAppwriteConfigured) return null;

  try {
    const [categoriesRes, sellersRes, productsRes] = await Promise.all([
      databases
        .listDocuments(APPWRITE_DATABASE_ID, 'categories', [
          Query.orderAsc('sort_order'),
          Query.limit(100),
        ])
        .catch(() => null),
      databases
        .listDocuments(APPWRITE_DATABASE_ID, 'sellers', [
          Query.orderAsc('$createdAt'),
          Query.limit(100),
        ])
        .catch(() => null),
      databases
        .listDocuments(APPWRITE_DATABASE_ID, 'products', [
          Query.orderDesc('$createdAt'),
          Query.limit(100),
        ])
        .catch(() => null),
    ]);

    const categories = (categoriesRes?.documents ?? []).map((d) =>
      toCategory(d as unknown as CategoryDocument),
    );
    const sellers = (sellersRes?.documents ?? []).map((d) =>
      toSeller(d as unknown as SellerDocument),
    );
    const products = (productsRes?.documents ?? []).map((d) =>
      toProduct(d as unknown as ProductDocument),
    );

    // Only treat it as a real catalog if at least one collection actually
    // returned documents; otherwise keep the mock fallback.
    if (categories.length === 0 && sellers.length === 0 && products.length === 0) {
      return null;
    }
    return { categories, sellers, products };
  } catch {
    return null;
  }
}
