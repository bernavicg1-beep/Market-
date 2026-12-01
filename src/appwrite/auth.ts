import { AppwriteException } from 'appwrite';
import type { Models } from 'appwrite';
import {
  APPWRITE_DATABASE_ID,
  ID,
  Permission,
  Role,
  account,
  databases,
  isAppwriteConfigured,
  clearCachedJwt,
} from './config';
import { OAuthProvider, AuthenticatorType } from 'appwrite';
import type { Role as AppRole, User } from '../types';

/**
 * Appwrite authentication + user profile documents (Part 4).
 *
 * - One auth account per user, one `users` document whose ID equals the auth
 *   user ID (see docs/appwrite-schema.md).
 * - Documents are written with per-document permissions: the owner can read,
 *   update and delete their own profile; admins work through the `admin` label.
 * - Every function returns a result object instead of throwing, so screens can
 *   show a message without try/catch in JSX.
 */

const USERS_COLLECTION = 'users';

export interface AuthResult {
  ok: boolean;
  user?: User;
  error?: string;
}

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
  phone?: string;
  role: Extract<AppRole, 'buyer' | 'seller'>;
}

export interface ProfilePatch {
  name?: string;
  phone?: string;
  location?: string;
  bio?: string;
  /** Role escalation is limited to buyer/seller; admin is never self-assigned. */
  role?: Extract<AppRole, 'buyer' | 'seller'>;
}

type AuthUser = Awaited<ReturnType<typeof account.get>>;

interface UserDocument extends Models.Document {
  name?: string;
  email?: string;
  phone?: string;
  role?: string;
  location?: string;
  bio?: string;
  verification_status?: boolean;
}

const APP_ROLES: AppRole[] = ['buyer', 'seller', 'admin'];

const asAppRole = (value: unknown): AppRole =>
  APP_ROLES.includes(value as AppRole) ? (value as AppRole) : 'buyer';

/** Check if the auth user has the admin label in Appwrite */
const hasAdminLabel = (authUser: AuthUser): boolean => {
  return (authUser.labels ?? []).includes('admin');
};

/** Human-readable message for the errors Appwrite actually returns. */
export function authErrorMessage(error: unknown): string {
  if (!isAppwriteConfigured) {
    return 'Appwrite is not configured. Set VITE_APPWRITE_ENDPOINT and VITE_APPWRITE_PROJECT_ID.';
  }
  if (error instanceof AppwriteException) {
    switch (error.code) {
      case 401:
        if (error.type === 'user_session_already_exists') {
          return 'A session is already active on this device. Sign out first, then try again.';
        }
        // Keep the real Appwrite reason visible instead of hiding every 401
        // behind a "wrong password" message.
        return error.type === 'user_invalid_credentials' || !error.message
          ? 'Incorrect email or password. Please try again.'
          : error.message;
      case 403:
        return 'This action is not allowed for your account.';
      case 409:
        return 'An account with this email already exists. Sign in instead.';
      case 429:
        return 'Too many attempts. Appwrite is rate limiting this network — wait a few minutes, then try once.';
      default:
        return error.code === 0
          ? 'Cannot reach Appwrite. Check your internet connection and try again.'
          : error.message;
    }
  }
  if (error instanceof TypeError) {
    return 'Cannot reach Appwrite. Check your internet connection and try again.';
  }
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

function mapUser(
  authUser: AuthUser,
  doc?: UserDocument | null,
  fallback?: { role?: AppRole; phone?: string },
): User {
  // Admin access: check both the profile document role AND the Appwrite user labels
  const isAdmin = asAppRole(doc?.role ?? fallback?.role) === 'admin' || hasAdminLabel(authUser);
  return {
    id: authUser.$id,
    name: doc?.name ?? authUser.name ?? 'Camiguin user',
    email: doc?.email ?? authUser.email,
    phone: doc?.phone ?? fallback?.phone ?? '',
    role: isAdmin ? 'admin' : asAppRole(doc?.role ?? fallback?.role),
    location: doc?.location ?? 'Camiguin',
    joinedAt: (doc?.$createdAt ?? authUser.$createdAt ?? new Date().toISOString()).slice(0, 10),
    verified: Boolean(authUser.emailVerification),
  };
}

async function fetchProfile(userId: string): Promise<UserDocument | null> {
  try {
    return (await databases.getDocument({
      databaseId: APPWRITE_DATABASE_ID,
      collectionId: USERS_COLLECTION,
      documentId: userId,
    })) as UserDocument;
  } catch (error) {
    if (error instanceof AppwriteException && error.code === 404) return null;
    throw error;
  }
}

async function createProfile(
  authUser: AuthUser,
  options: { role: AppRole; phone?: string; location?: string },
): Promise<UserDocument> {
  const owner = Role.user(authUser.$id);
  const document = await databases.createDocument({
    databaseId: APPWRITE_DATABASE_ID,
    collectionId: USERS_COLLECTION,
    documentId: authUser.$id,
    data: {
      name: authUser.name || 'Camiguin user',
      email: authUser.email,
      phone: options.phone ?? '',
      role: options.role,
      location: options.location ?? 'Camiguin',
      verification_status: Boolean(authUser.emailVerification),
    },
    permissions: [
      Permission.read(owner),
      Permission.update(owner),
      Permission.delete(owner),
    ],
  });
  return document as UserDocument;
}

/** Create the profile document if the account does not have one yet. */
async function ensureProfile(
  authUser: AuthUser,
  options: { role?: AppRole; phone?: string; location?: string } = {},
): Promise<UserDocument | null> {
  const existing = await fetchProfile(authUser.$id);
  if (existing) return existing;

  try {
    return await createProfile(authUser, {
      role: options.role ?? 'buyer',
      phone: options.phone,
      location: options.location,
    });
  } catch (error) {
    // A parallel request may have created it first.
    if (error instanceof AppwriteException && error.code === 409) {
      return fetchProfile(authUser.$id);
    }
    throw error;
  }
}

/**
 * A stalled request must never leave the screen spinning forever: fail with a
 * readable message instead of hanging the Sign in / Create account button.
 */
function withAuthTimeout<T>(promise: Promise<T>, ms = 25000): Promise<T> {
  return Promise.race([
    promise,
    new Promise<never>((_, reject) =>
      setTimeout(
        () => reject(new Error('Appwrite did not respond in time. Check your internet connection and try again.')),
        ms,
      ),
    ),
  ]);
}

const isSessionAlreadyActive = (error: unknown): boolean =>
  error instanceof AppwriteException && error.type === 'user_session_already_exists';

/** Drop a stale session left on this device; a live session blocks new sign-ins. */
async function clearActiveSession(): Promise<void> {
  try {
    await account.deleteSession({ sessionId: 'current' });
  } catch {
    // Nothing to clear.
  }
}

/** Create the Appwrite account, start a session and write the profile document. */
export async function registerAccount(input: RegisterInput): Promise<AuthResult> {
  if (!isAppwriteConfigured) return { ok: false, error: authErrorMessage(null) };

  try {
    return await withAuthTimeout(registerAccountInner(input));
  } catch (error) {
    return { ok: false, error: authErrorMessage(error) };
  }
}

async function registerAccountInner(input: RegisterInput): Promise<AuthResult> {
  try {
    // A leftover session from an earlier attempt makes Appwrite reject both
    // account creation and session creation, so clear it first.
    await clearActiveSession();

    await account.create({
      userId: ID.unique(),
      email: input.email.trim(),
      password: input.password,
      name: input.name.trim(),
    });

    try {
      await account.createEmailPasswordSession({
        email: input.email.trim(),
        password: input.password,
      });
    } catch (sessionError) {
      // One retry after clearing a session that raced with this sign-up.
      if (!isSessionAlreadyActive(sessionError)) throw sessionError;
      await clearActiveSession();
      await account.createEmailPasswordSession({
        email: input.email.trim(),
        password: input.password,
      });
    }

    const authUser = await account.get();
    let doc: UserDocument | null = null;

    try {
      doc = await ensureProfile(authUser, { role: input.role, phone: input.phone });
    } catch (profileError) {
      // The account exists, so never fail the signup: the profile is retried on
      // the next load by getCurrentUser().
      console.error('Profile document could not be created:', profileError);
    }

    return { ok: true, user: mapUser(authUser, doc, { role: input.role, phone: input.phone }) };
  } catch (error) {
    // An earlier attempt may have created the account before failing; try to
    // sign in with the same credentials instead of dead-ending on "exists".
    if (error instanceof AppwriteException && error.code === 409) {
      return signInWithPassword(input.email, input.password);
    }
    return { ok: false, error: authErrorMessage(error) };
  }
}

/** Email + password sign in, then load the profile document. */
export async function signInWithPassword(email: string, password: string): Promise<AuthResult> {
  if (!isAppwriteConfigured) return { ok: false, error: authErrorMessage(null) };

  try {
    return await withAuthTimeout(signInInner(email, password));
  } catch (error) {
    return { ok: false, error: authErrorMessage(error) };
  }
}

async function signInInner(email: string, password: string): Promise<AuthResult> {
  try {
    try {
      await account.createEmailPasswordSession({ email: email.trim(), password });
    } catch (sessionError) {
      // A stale session on the device blocks new sign-ins; clear it and retry.
      if (!isSessionAlreadyActive(sessionError)) throw sessionError;
      await clearActiveSession();
      await account.createEmailPasswordSession({ email: email.trim(), password });
    }
    const authUser = await account.get();
    let doc: UserDocument | null = null;

    try {
      doc = await ensureProfile(authUser);
    } catch (profileError) {
      console.error('Profile document could not be loaded:', profileError);
    }

    return { ok: true, user: mapUser(authUser, doc) };
  } catch (error) {
    return { ok: false, error: authErrorMessage(error) };
  }
}

/** Delete the current Appwrite session (this device only). */
export async function signOutSession(): Promise<void> {
  try {
    await account.deleteSession({ sessionId: 'current' });
  } catch (error) {
    // Already signed out or the session expired — nothing to clean up.
    console.warn('Sign-out session cleanup skipped:', error);
  } finally {
    clearCachedJwt();
  }
}

/** Restore the session on app start. Returns null for users or network errors. */
export async function getCurrentUser(): Promise<User | null> {
  if (!isAppwriteConfigured) return null;

  try {
    const authUser = await account.get();
    let doc: UserDocument | null = null;

    try {
      doc = await ensureProfile(authUser);
    } catch (profileError) {
      console.error('Profile document could not be ensured:', profileError);
    }

    return mapUser(authUser, doc);
  } catch (error) {
    if (error instanceof AppwriteException && error.code === 401) return null;
    console.error('Session restore failed:', error);
    return null;
  }
}

/** Update the account name and the profile document fields that changed. */
export async function updateUserProfile(patch: ProfilePatch): Promise<AuthResult> {
  if (!isAppwriteConfigured) return { ok: false, error: authErrorMessage(null) };

  try {
    const authUser = await account.get();

    if (patch.name && patch.name.trim() && patch.name.trim() !== authUser.name) {
      await account.updateName({ name: patch.name.trim() });
    }

    const data: Record<string, unknown> = {};
    if (patch.name !== undefined) data.name = patch.name.trim();
    if (patch.phone !== undefined) data.phone = patch.phone.trim();
    if (patch.location !== undefined) data.location = patch.location.trim();
    if (patch.bio !== undefined) data.bio = patch.bio.trim();
    if (patch.role === 'buyer' || patch.role === 'seller') data.role = patch.role;

    let doc = await fetchProfile(authUser.$id);
    if (!doc) {
      doc = await createProfile(authUser, {
        role: patch.role ?? 'buyer',
        phone: patch.phone,
        location: patch.location,
      });
    }

    if (Object.keys(data).length > 0) {
      await databases.updateDocument({
        databaseId: APPWRITE_DATABASE_ID,
        collectionId: USERS_COLLECTION,
        documentId: authUser.$id,
        data,
      });
    }

    const [freshUser, updatedDoc] = await Promise.all([
      account.get(),
      fetchProfile(authUser.$id),
    ]);

    return { ok: true, user: mapUser(freshUser, updatedDoc) };
  } catch (error) {
    return { ok: false, error: authErrorMessage(error) };
  }
}

/** Send the Appwrite verification email (link returns to /profile). */
export async function sendEmailVerification(): Promise<AuthResult> {
  try {
    await account.createVerification({ url: `${window.location.origin}/profile` });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: authErrorMessage(error) };
  }
}

/** Finish email verification with the userId/secret from the email link. */
export async function confirmEmailVerification(userId: string, secret: string): Promise<AuthResult> {
  try {
    await account.updateVerification({ userId, secret });
    const authUser = await account.get();

    try {
      await databases.updateDocument({
        databaseId: APPWRITE_DATABASE_ID,
        collectionId: USERS_COLLECTION,
        documentId: authUser.$id,
        data: { verification_status: true },
      });
    } catch (docError) {
      console.warn('verification_status could not be stored:', docError);
    }

    return { ok: true, user: mapUser(authUser) };
  } catch (error) {
    return { ok: false, error: authErrorMessage(error) };
  }
}

/** Sign in with OAuth2 provider (Google/Facebook). Redirects to OAuth flow. */
export async function signInWithOAuth(provider: OAuthProvider): Promise<AuthResult> {
  if (!isAppwriteConfigured) return { ok: false, error: authErrorMessage(null) };

  try {
    // Appwrite OAuth redirects to the provider and returns via success/failure URL
    const successUrl = `${window.location.origin}/home`;
    const failureUrl = `${window.location.origin}/login?error=oauth_failed`;
    const result = account.createOAuth2Session(provider, successUrl, failureUrl);
    // If result is a string, it's the URL to redirect to
    if (typeof result === 'string') {
      window.location.href = result;
      return { ok: true };
    }
    return { ok: true };
  } catch (error) {
    return { ok: false, error: authErrorMessage(error) };
  }
}

/** Enable or disable MFA on the account. */
export async function toggleMFA(mfaEnabled: boolean): Promise<AuthResult> {
  if (!isAppwriteConfigured) return { ok: false, error: authErrorMessage(null) };

  try {
    const result = await account.updateMFA({ mfa: mfaEnabled });
    return { ok: true, user: mapUser(result) };
  } catch (error) {
    return { ok: false, error: authErrorMessage(error) };
  }
}

/** Add an authenticator app to be used as an MFA factor. */
export async function addMFAAuthenticator(): Promise<AuthResult> {
  if (!isAppwriteConfigured) return { ok: false, error: authErrorMessage(null) };

  try {
    await account.createMFAAuthenticator({ type: AuthenticatorType.Totp });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: authErrorMessage(error) };
  }
}

/** Verify an authenticator app after adding it using the createMfaAuthenticator method. */
export async function verifyMFAAuthenticator(code: string): Promise<AuthResult> {
  if (!isAppwriteConfigured) return { ok: false, error: authErrorMessage(null) };

  try {
    await account.updateMFAAuthenticator({ type: AuthenticatorType.Totp, otp: code });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: authErrorMessage(error) };
  }
}

/** Send the password recovery email (link returns to /login with userId+secret). */
export async function requestPasswordReset(email: string): Promise<AuthResult> {
  if (!isAppwriteConfigured) return { ok: false, error: authErrorMessage(null) };

  try {
    await account.createRecovery({
      email: email.trim(),
      url: `${window.location.origin}/login`,
    });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: authErrorMessage(error) };
  }
}

/** Set the new password after the recovery link is opened. */
export async function completePasswordReset(
  userId: string,
  secret: string,
  password: string,
): Promise<AuthResult> {
  try {
    await account.updateRecovery({ userId, secret, password });
    return { ok: true };
  } catch (error) {
    return { ok: false, error: authErrorMessage(error) };
  }
}
