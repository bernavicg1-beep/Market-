import { storageMetrics } from './storage-metrics.js';

/**
 * Appwrite Function: push notifications + storage metrics for COM.
 *
 * The Appwrite plan allows one function, so this one routes on the body:
 * `{ "action": "storage-metrics" }` returns real Cloudinary usage and R2
 * bucket metrics for the admin Storage monitor page (see storage-metrics.js).
 *
 * Trigger push the same way as before, with a JSON body:
 * {
 *   "event": "new_order" | "order_status_changed" | "chat_message",
 *   "targetUserId": "userId string",
 *   "orderId": "order ID string (for order events)",
 *   "buyerName": "buyer name string",
 *   "orderStatus": "order status string",
 *   "threadId": "chat thread ID string (for chat events)",
 *   "message": "message text"
 * }
 *
 * Environment variables required:
 * - ONESIGNAL_APP_ID
 * - ONESIGNAL_REST_API_KEY
 */

const API_URL = 'https://api.onesignal.com';

function onesignalConfig() {
  const appId = process.env.ONESIGNAL_APP_ID;
  const restApiKey = process.env.ONESIGNAL_REST_API_KEY;
  if (!appId || !restApiKey) {
    throw new Error('ONESIGNAL_APP_ID and ONESIGNAL_REST_API_KEY are required');
  }
  return { appId, restApiKey };
}

async function sendPush({ externalIds, title, body, data = {} }) {
  const { appId, restApiKey } = onesignalConfig();

  const payload = {
    app_id: appId,
    target_channel: 'push',
    include_aliases: { external_id: externalIds },
    headings: { en: title },
    contents: { en: body },
    custom_data: data,
  };

  const response = await fetch(`${API_URL}/notifications?c=push`, {
    method: 'POST',
    headers: {
      Authorization: `Key ${restApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const text = await response.text();
  let result;
  try {
    result = text ? JSON.parse(text) : {};
  } catch {
    result = { raw: text };
  }

  if (!response.ok) {
    const reason = result?.errors?.[0]?.title ?? result?.message ?? text ?? 'unknown error';
    throw new Error(`OneSignal failed (${response.status}): ${reason}`);
  }

  return result;
}

export default async ({ req, res, log, error }) => {
  try {
    let body = req.body || req.bodyJson || {};
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        body = {};
      }
    }

    if (body.action === 'storage-metrics') {
      const metrics = await storageMetrics({ req });
      log('Storage metrics collected');
      return res.json(metrics);
    }

    const { event, targetUserId, orderId, buyerName, orderStatus, threadId, message } = body;

    if (!targetUserId) {
      return res.json({ error: 'targetUserId is required' }, 400);
    }

    let title, bodyText, data;

    switch (event) {
      case 'new_order':
        if (!orderId || !buyerName) {
          return res.json({ error: 'orderId and buyerName are required for new_order' }, 400);
        }
        title = 'New Order';
        bodyText = `${buyerName} placed a new order`;
        data = { orderId, type: 'new_order' };
        break;

      case 'order_status_changed':
        if (!orderId || !orderStatus || !buyerName) {
          return res.json({ error: 'orderId, orderStatus, and buyerName are required for order_status_changed' }, 400);
        }
        title = 'Order Status Updated';
        bodyText = `Your order #${orderId} is now ${orderStatus}`;
        data = { orderId, type: 'order_update' };
        break;

      case 'chat_message':
        if (!threadId || !message) {
          return res.json({ error: 'threadId and message are required for chat_message' }, 400);
        }
        title = 'New Message';
        bodyText = message;
        data = { threadId, type: 'chat_message' };
        break;

      default:
        return res.json({ error: `Unknown event: ${event}` }, 400);
    }

    await sendPush({
      externalIds: [targetUserId],
      title,
      body: bodyText,
      data,
    });

    log(`Push sent: ${event} to ${targetUserId}`);
    return res.json({ success: true, event, targetUserId });
  } catch (err) {
    error(err);
    return res.json({ error: err instanceof Error ? err.message : 'Unknown error' }, 500);
  }
};