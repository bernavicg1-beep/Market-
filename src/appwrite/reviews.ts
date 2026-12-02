import { databases, ID, Permission, Role, Query, APPWRITE_DATABASE_ID } from './config';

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

export async function createReview(
  productId: string,
  userId: string,
  userName: string,
  rating: number,
  title?: string,
  body?: string
): Promise<Review> {
  const review = await databases.createDocument(
    APPWRITE_DATABASE_ID,
    'reviews',
    ID.unique(),
    {
      productId,
      userId,
      userName,
      rating,
      title,
      body,
    },
    [
      Permission.read(Role.any()),
      Permission.update(Role.user(userId)),
      Permission.delete(Role.user(userId)),
    ]
  );

  return {
    id: review.$id,
    productId: review.productId,
    userId: review.userId,
    userName: review.userName,
    rating: review.rating,
    title: review.title,
    body: review.body,
    createdAt: review.createdAt,
  };
}

export async function getReviewsForProduct(productId: string): Promise<Review[]> {
  const result = await databases.listDocuments(
    APPWRITE_DATABASE_ID,
    'reviews',
    [Query.equal('productId', productId), Query.orderDesc('$createdAt')]
  );

  return result.documents.map((doc) => ({
    id: doc.$id,
    productId: doc.productId,
    userId: doc.userId,
    userName: doc.userName,
    rating: doc.rating,
    title: doc.title,
    body: doc.body,
    createdAt: doc.createdAt,
  }));
}

export async function getAllReviews(limit = 50): Promise<Review[]> {
  const result = await databases.listDocuments(
    APPWRITE_DATABASE_ID,
    'reviews',
    [Query.orderDesc('$createdAt'), Query.limit(limit)],
  );
  return result.documents.map((doc) => ({
    id: doc.$id,
    productId: doc.productId,
    userId: doc.userId,
    userName: doc.userName,
    rating: doc.rating,
    title: doc.title,
    body: doc.body,
    createdAt: doc.createdAt,
  }));
}

export async function deleteReview(reviewId: string): Promise<boolean> {
  try {
    await databases.deleteDocument(APPWRITE_DATABASE_ID, 'reviews', reviewId);
    return true;
  } catch (error) {
    console.error('Failed to delete review:', error);
    return false;
  }
}