import { Account, Client, Databases, Functions, ID, Permission, Query, Realtime, Role, Storage } from 'appwrite';

/**
 * Appwrite client shared by the app.
 *
 * Only the public endpoint and project id are read here — API keys stay on the
 * server (scripts/ and cloudflare/). Nothing in this module is used for secrets.
 */
const endpoint = import.meta.env.VITE_APPWRITE_ENDPOINT ?? '';
const projectId = import.meta.env.VITE_APPWRITE_PROJECT_ID ?? '';

export const APPWRITE_DATABASE_ID = 'camiguin-market';

export const isAppwriteConfigured = Boolean(endpoint && projectId);

const client = new Client();

if (isAppwriteConfigured) {
  client.setEndpoint(endpoint).setProject(projectId);
}

export const account = new Account(client);
export const databases = new Databases(client);
export const storage = new Storage(client);

export const functions = new Functions(client);
export const realtime = new Realtime(client);
export { client, ID, Permission, Query, Role };

interface CachedJwt {
  value: string;
  expiresAt: number;
}

const JWT_LIFETIME_MS = 14 * 60 * 1000;
let cachedJwt: CachedJwt | null = null;

/**
 * Short-lived Appwrite JWT used by the R2 upload Worker to prove which user is
 * uploading. Cached until shortly before it expires.
 */
export async function createUserJwt(): Promise<string> {
  if (!isAppwriteConfigured) {
    throw new Error('Appwrite is not configured: set VITE_APPWRITE_ENDPOINT and VITE_APPWRITE_PROJECT_ID');
  }

  if (cachedJwt && cachedJwt.expiresAt > Date.now()) {
    return cachedJwt.value;
  }

  const jwt = await account.createJWT();
  cachedJwt = { value: jwt.jwt, expiresAt: Date.now() + JWT_LIFETIME_MS };
  return jwt.jwt;
}

export function clearCachedJwt(): void {
  cachedJwt = null;
}
