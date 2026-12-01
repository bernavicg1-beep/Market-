/**
 * OneSignal helpers for marketplace push notifications.
 *
 * Users are identified by their Appwrite user ID: the app logs the device in
 * with `OneSignal.login(appwriteUserId)`, so notifications are addressed with
 * `external_id`, never with device tokens.
 *
 * The REST API key stays on the server. Call sendPush() from a backend (API
 * route or Appwrite Function) — never from the app.
 */
import { loadEnv, required } from './env.mjs';

loadEnv();

const API_URL = 'https://api.onesignal.com';

export function onesignalConfig() {
  required(['ONESIGNAL_APP_ID', 'ONESIGNAL_REST_API_KEY']);

  return {
    appId: process.env.ONESIGNAL_APP_ID,
    restApiKey: process.env.ONESIGNAL_REST_API_KEY,
  };
}

/** Low-level REST call; throws with OneSignal's error title on a non-2xx. */
export async function onesignalRequest(path, { method = 'GET', body } = {}) {
  const { restApiKey } = onesignalConfig();

  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: {
      Authorization: `Key ${restApiKey}`,
      'Content-Type': 'application/json',
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  const text = await response.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }

  if (!response.ok) {
    const reason = data?.errors?.[0]?.title ?? data?.message ?? text ?? 'unknown error';
    throw new Error(`OneSignal ${method} ${path} failed (${response.status}): ${reason}`);
  }

  return data;
}

/**
 * Send a push to one or more Appwrite users.
 *
 * Either pass a templateId (copy managed in the OneSignal dashboard) or a
 * title/body. `data` lands in the notification payload for the app to route on.
 */
export async function sendPush({
  externalIds,
  templateId,
  title,
  body,
  data = {},
  idempotencyKey,
} = {}) {
  if (!Array.isArray(externalIds) || externalIds.length === 0) {
    throw new Error('sendPush needs externalIds (Appwrite user IDs)');
  }
  if (!templateId && !(title && body)) {
    throw new Error('sendPush needs either templateId or both title and body');
  }

  const { appId } = onesignalConfig();

  const payload = {
    app_id: appId,
    target_channel: 'push',
    include_aliases: { external_id: externalIds },
    ...(templateId ? { template_id: templateId } : { headings: { en: title }, contents: { en: body } }),
    custom_data: data,
  };

  // Same idempotencyKey → OneSignal drops the duplicate (safe retries).
  if (idempotencyKey) payload.idempotency_key = idempotencyKey;

  return onesignalRequest('/notifications?c=push', { method: 'POST', body: payload });
}
