import {
  databases,
  ID,
  isAppwriteConfigured,
  Permission,
  Query,
  Role,
} from './config';
import {
  APPWRITE_DATABASE_ID,
  toProduct,
  type ProductDocument,
} from './catalog';
import { PLACEHOLDER_PRODUCT_PHOTO } from '../lib/media';
import type { Product } from '../types';

export interface CreateListingInput {
  title: string;
  description: string;
  price: number;
  categoryId: string;
  stock: number;
  condition: Product['condition'];
  location: string;
  barangay?: string;
  photos: string[];
}

/**
 * Find the seller document owned by an Appwrite user.
 * Returns the seller document id, or null when none exists.
 */
export async function resolveSellerIdForUser(userId: string): Promise<string | null> {
  if (!isAppwriteConfigured || !userId) return null;
  try {
    const res = await databases.listDocuments(APPWRITE_DATABASE_ID, 'sellers', [
      Query.equal('user_id', userId),
      Query.limit(1),
    ]);
    const doc = (res.documents ?? [])[0];
    return doc ? doc.$id : null;
  } catch {
    return null;
  }
}

function cleanPhotos(photos: string[]): string[] {
  return photos.filter((photo) => {
    if (!photo) return false;
    // Only persist URLs that survive a reload: http(s) or site-relative paths.
    // Blob URLs created by `URL.createObjectURL` are preview-only.
    if (photo.startsWith('blob:')) return false;
    if (photo.startsWith('http://') || photo.startsWith('https://') || photo.startsWith('/')) {
      return true;
    }
    return false;
  });
}

/** Keep the placeholder out of stored data only when a real photo exists. */
function photosForStorage(photos: string[]): string[] {
  const cleaned = cleanPhotos(photos).filter(
    (photo) => photo !== PLACEHOLDER_PRODUCT_PHOTO,
  );
  return cleaned.length > 0 ? cleaned : [PLACEHOLDER_PRODUCT_PHOTO];
}

export async function createListing(
  input: CreateListingInput,
  ownerId: string,
  sellerId: string,
): Promise<Product | null> {
  if (!isAppwriteConfigured) return null;
  const id = ID.unique();
  const data: Record<string, unknown> = {
    seller_id: sellerId,
    category_id: input.categoryId,
    title: input.title,
    description: input.description,
    price: input.price,
    stock: input.stock,
    condition: input.condition,
    status: 'active',
    location: input.location,
    barangay: input.barangay ?? '',
    photos: photosForStorage(input.photos),
    rating: 0,
    review_count: 0,
    sold: 0,
    views: 0,
  };

  const doc = await databases.createDocument(APPWRITE_DATABASE_ID, 'products', id, data, [
    Permission.read(Role.any()),
    Permission.update(Role.user(ownerId)),
    Permission.delete(Role.user(ownerId)),
  ]);
  return toProduct(doc as unknown as ProductDocument);
}

export async function updateListing(
  id: string,
  patch: Partial<Product>,
): Promise<Product | null> {
  if (!isAppwriteConfigured) return null;
  const data: Record<string, unknown> = {};
  if (patch.title !== undefined) data.title = patch.title;
  if (patch.description !== undefined) data.description = patch.description;
  if (patch.price !== undefined) data.price = patch.price;
  if (patch.stock !== undefined) data.stock = patch.stock;
  if (patch.categoryId !== undefined) data.category_id = patch.categoryId;
  if (patch.condition !== undefined) data.condition = patch.condition;
  if (patch.location !== undefined) data.location = patch.location;
  if (patch.barangay !== undefined) data.barangay = patch.barangay;
  if (patch.status !== undefined) data.status = patch.status;
  if (patch.flagged !== undefined) data.flagged = patch.flagged;
  if (patch.photos !== undefined) data.photos = photosForStorage(patch.photos);

  if (Object.keys(data).length === 0) return null;
  const doc = await databases.updateDocument(APPWRITE_DATABASE_ID, 'products', id, data);
  return toProduct(doc as unknown as ProductDocument);
}

export async function archiveListing(id: string): Promise<Product | null> {
  return updateListing(id, { status: 'archived' });
}
