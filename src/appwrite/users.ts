import { APPWRITE_DATABASE_ID, Query, databases, isAppwriteConfigured } from './config';
import type { Role } from '../types';

/**
 * Account list for the admin dashboard, read from the `users` profile
 * collection (signed-in read, one document per auth user).
 */

export interface AccountRow {
  id: string;
  name: string;
  email: string;
  role: Role;
  joinedAt: string;
}

const ROLES: Role[] = ['buyer', 'seller', 'admin'];

const asRole = (value: unknown): Role => (ROLES.includes(value as Role) ? (value as Role) : 'buyer');

export async function fetchAccounts(): Promise<AccountRow[] | null> {
  if (!isAppwriteConfigured) return null;

  try {
    const response = await databases.listDocuments(APPWRITE_DATABASE_ID, 'users', [
      Query.orderDesc('$createdAt'),
      Query.limit(50),
    ]);

    return response.documents.map((doc) => {
      const data = doc as unknown as Record<string, unknown> & { $createdAt?: string };
      return {
        id: doc.$id,
        name: String(data.name ?? 'Camiguin user'),
        email: String(data.email ?? ''),
        role: asRole(data.role),
        joinedAt: String(data.$createdAt ?? '').slice(0, 10),
      };
    });
  } catch (error) {
    console.error('Could not load accounts from Appwrite:', error);
    return null;
  }
}
