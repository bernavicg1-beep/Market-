import OneSignal from 'react-onesignal';

const appId = import.meta.env.VITE_ONESIGNAL_APP_ID;

let initialising: Promise<void> | undefined;

/**
 * Safe to call on every page load: the SDK is initialised once.
 * The App ID is a public identifier — the REST API key stays on the server.
 */
export function initializeOneSignal(): Promise<void> {
  if (!appId) throw new Error('VITE_ONESIGNAL_APP_ID is not set');

  initialising ??= OneSignal.init({ appId });
  return initialising;
}

/**
 * Link this device to the Appwrite user. `sendPush()` targets the account by
 * this external_id, so call it right after sign-in.
 */
export async function loginOneSignalUser(appwriteUserId: string): Promise<void> {
  await initializeOneSignal();
  await OneSignal.login(appwriteUserId);
}

/** Unlink the device on sign-out so the next account does not inherit pushes. */
export async function logoutOneSignalUser(): Promise<void> {
  await initializeOneSignal();
  await OneSignal.logout();
}

/** Resolve after `ms` even if the promise never settles, so UI flows cannot hang. */
function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T | undefined> {
  return Promise.race([
    promise.catch(() => undefined),
    new Promise<undefined>((resolve) => setTimeout(() => resolve(undefined), ms)),
  ]);
}

/**
 * Push login must never block authentication: the OneSignal SDK can stall in a
 * WebView (no permission, offline, blocked script), and sign-in has to finish
 * regardless. Fire-and-forget this from the auth flow.
 */
export async function safeLoginOneSignalUser(appwriteUserId: string): Promise<void> {
  try {
    await withTimeout(loginOneSignalUser(appwriteUserId), 8000);
  } catch (error) {
    console.warn('OneSignal login skipped:', error);
  }
}

/** Same guarantee for sign-out: never let push cleanup stop the user leaving. */
export async function safeLogoutOneSignalUser(): Promise<void> {
  try {
    await withTimeout(logoutOneSignalUser(), 5000);
  } catch (error) {
    console.warn('OneSignal logout skipped:', error);
  }
}

/** Ask for permission — call from a click handler, not on page load. */
export async function enablePushNotifications(): Promise<boolean> {
  await initializeOneSignal();
  return OneSignal.Notifications.requestPermission();
}

/**
 * Fire-and-forget permission prompt. Safe to call after sign-in or first order:
 * if permission is already granted or denied, OneSignal will not re-prompt.
 * Never blocks the calling flow.
 */
export async function safeEnablePushNotifications(): Promise<boolean | null> {
  try {
    await initializeOneSignal();
    if (OneSignal.Notifications.permission) return null; // Already decided — no toast
    const granted = await withTimeout(OneSignal.Notifications.requestPermission(), 10000);
    return granted ?? OneSignal.Notifications.permission;
  } catch (error) {
    console.warn('Push permission prompt skipped:', error);
    return null;
  }
}


