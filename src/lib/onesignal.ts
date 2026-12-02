import { Capacitor } from '@capacitor/core';
import OneSignal from 'react-onesignal';

const appId = import.meta.env.VITE_ONESIGNAL_APP_ID;
const isNative = Capacitor.isNativePlatform();

let initialising: Promise<void> | undefined;

/** The native Capacitor plugin is only loaded on a device/emulator. */
async function nativeOneSignal() {
  const module = await import('@onesignal/capacitor-plugin');
  return module.default;
}

/** True inside the Android/iOS shell (Capacitor). */
export function isNativePushAvailable(): boolean {
  return isNative;
}

/** Browsers can only do Web Push when the Notification + service worker APIs exist. */
export function isWebPushSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'Notification' in window &&
    'serviceWorker' in navigator
  );
}

/** Whether the current platform can request push permission at all. */
export function pushSupported(): boolean {
  return isNative || isWebPushSupported();
}

/**
 * Safe to call on every page load: the SDK is initialised once.
 * The App ID is a public identifier — the REST API key stays on the server.
 */
export function initializeOneSignal(): Promise<void> {
  if (!appId) throw new Error('VITE_ONESIGNAL_APP_ID is not set');

  initialising ??= (async () => {
    if (isNative) {
      const plugin = await nativeOneSignal();
      await plugin.initialize(appId);
    } else {
      await OneSignal.init({ appId });
    }
  })().catch((error) => {
    // Do not cache a failed init: a later retry (e.g. after network returns)
    // should be able to initialise again.
    initialising = undefined;
    throw error;
  });

  return initialising;
}

/**
 * Link this device to the Appwrite user. `sendPush()` targets the account by
 * this external_id, so call it right after sign-in.
 */
export async function loginOneSignalUser(appwriteUserId: string): Promise<void> {
  await initializeOneSignal();
  if (isNative) {
    const plugin = await nativeOneSignal();
    await plugin.login(appwriteUserId);
  } else {
    await OneSignal.login(appwriteUserId);
  }
}

/** Unlink the device on sign-out so the next account does not inherit pushes. */
export async function logoutOneSignalUser(): Promise<void> {
  await initializeOneSignal();
  if (isNative) {
    const plugin = await nativeOneSignal();
    await plugin.logout();
  } else {
    await OneSignal.logout();
  }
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

async function hasPushPermission(): Promise<boolean> {
  if (isNative) {
    const plugin = await nativeOneSignal();
    return plugin.Notifications.hasPermission();
  }
  return Boolean(OneSignal.Notifications.permission);
}

/**
 * Ask for permission — call from a click handler, not on page load.
 *
 * On Android the native Capacitor SDK shows the real OS permission prompt.
 * In a browser that lacks Web Push, throw a message the UI can show instead of
 * OneSignal's low-level "This browser does not support Web Push notifications".
 */
export async function enablePushNotifications(): Promise<boolean> {
  if (!isNative && !isWebPushSupported()) {
    throw new Error(
      'Push notifications are not available in this browser. Install the Camiguin Market Android app to enable them.',
    );
  }

  await initializeOneSignal();
  if (isNative) {
    const plugin = await nativeOneSignal();
    return plugin.Notifications.requestPermission(false);
  }
  return OneSignal.Notifications.requestPermission();
}

/**
 * Fire-and-forget permission prompt. Safe to call after sign-in or first order:
 * if permission is already granted or denied, OneSignal will not re-prompt.
 * Never blocks the calling flow.
 */
export async function safeEnablePushNotifications(): Promise<boolean | null> {
  if (!pushSupported()) return null;
  try {
    await initializeOneSignal();
    if (await hasPushPermission()) return null; // Already decided — no toast
    const granted = await withTimeout(enablePushNotifications(), 10000);
    return granted ?? null;
  } catch (error) {
    console.warn('Push permission prompt skipped:', error);
    return null;
  }
}

export interface PushClickData {
  type?: string;
  orderId?: string;
  threadId?: string;
  productId?: string;
}

/**
 * Subscribe to notification taps on the current platform.
 * Returns an unsubscribe function.
 */
export async function addPushClickListener(
  handler: (data: PushClickData) => void,
): Promise<() => void> {
  await initializeOneSignal();

  if (isNative) {
    const plugin = await nativeOneSignal();
    const listener = (event: unknown) => {
      const data = (event as { notification?: { additionalData?: unknown } })?.notification
        ?.additionalData;
      if (data && typeof data === 'object') handler(data as PushClickData);
    };
    plugin.Notifications.addEventListener('click', listener);
    return () => plugin.Notifications.removeEventListener('click', listener);
  }

  const listener = (event: unknown) => {
    const data = (event as { notification?: { custom_data?: unknown } })?.notification
      ?.custom_data;
    if (data && typeof data === 'object') handler(data as PushClickData);
  };
  OneSignal.Notifications.addEventListener('click', listener);
  return () => OneSignal.Notifications.removeEventListener('click', listener);
}
