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

/** Ask for permission — call from a click handler, not on page load. */
export async function enablePushNotifications(): Promise<boolean> {
  await initializeOneSignal();
  return OneSignal.Notifications.requestPermission();
}
