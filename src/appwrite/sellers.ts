import {
  databases,
  ID,
  isAppwriteConfigured,
  Permission,
  Query,
  Role,
} from './config';
import { APPWRITE_DATABASE_ID, toSeller, type SellerDocument } from './catalog';
import type { Seller, User } from '../types';

/** The storefront document linked to an Appwrite user, if one exists. */
export async function getSellerForUser(userId: string): Promise<Seller | null> {
  if (!isAppwriteConfigured || !userId) return null;
  try {
    const res = await databases.listDocuments(APPWRITE_DATABASE_ID, 'sellers', [
      Query.equal('user_id', userId),
      Query.limit(1),
    ]);
    const doc = (res.documents ?? [])[0];
    return doc ? toSeller(doc as unknown as SellerDocument) : null;
  } catch {
    return null;
  }
}

/**
 * Resolve the signed-in seller's storefront, creating one on first use.
 * The created document belongs to this user, so every listing written after
 * this point is attributed to them rather than to a bundled demo seller.
 */
export async function updateSellerStatus(
  sellerId: string,
  status: 'pending' | 'active' | 'suspended',
): Promise<Seller | null> {
  if (!isAppwriteConfigured) return null;
  try {
    const doc = await databases.updateDocument(
      APPWRITE_DATABASE_ID,
      'sellers',
      sellerId,
      { status, verified: status === 'active' },
    );
    return toSeller(doc as unknown as SellerDocument);
  } catch (error) {
    console.error('Failed to update seller:', error);
    return null;
  }
}

export async function ensureSellerProfile(user: User): Promise<Seller | null> {
  if (!isAppwriteConfigured || !user.id) return null;
  const existing = await getSellerForUser(user.id);
  if (existing) return existing;

  const ownerName = (user.name || 'Camiguin seller').slice(0, 120);
  try {
    const doc = await databases.createDocument(
      APPWRITE_DATABASE_ID,
      'sellers',
      ID.unique(),
      {
        user_id: user.id,
        store_name: `${ownerName}'s Store`.slice(0, 120),
        owner_name: ownerName,
        location: (user.location || 'Camiguin').slice(0, 128),
        status: 'pending',
        rating: 0,
        review_count: 0,
        verified: false,
        response_time: 'Replies in ~1 hr',
      },
      [
        Permission.read(Role.any()),
        Permission.update(Role.user(user.id)),
        Permission.delete(Role.user(user.id)),
      ],
    );
    return toSeller(doc as unknown as SellerDocument);
  } catch {
    // The user_id unique index may have won a race; read the winner.
    return getSellerForUser(user.id);
  }
}
