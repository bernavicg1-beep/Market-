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
 *   "event": "new_order" | "order_status_changed" | "chat_message" | "restock_alert",
 *   "targetUserId": "userId string (required for new_order/order_status_changed/chat_message)",
 *   "orderId": "order ID string (for order events)",
 *   "buyerName": "buyer name string",
 *   "orderStatus": "order status string",
 *   "threadId": "chat thread ID string (for chat events)",
 *   "message": "message text",
 *   "productId": "product ID string (for restock_alert)",
 *   "productTitle": "product title string (for restock_alert)"
 * }
 *
 * For restock_alert: the function queries the Appwrite database for all
 * users who favorited the product and have restock alerts enabled, then
 * sends a push notification to each via OneSignal.
 *
 * Environment variables required:
 * - ONESIGNAL_APP_ID
 * - ONESIGNAL_REST_API_KEY
 * - APPWRITE_ENDPOINT (optional, defaults to https://sgp.cloud.appwrite.io/v1)
 * - APPWRITE_PROJECT_ID (optional)
 * - APPWRITE_API_KEY (optional, for server-side DB queries)
 * - APPWRITE_DATABASE (optional, defaults to camiguin_db)
 */

const API_URL = 'https://api.onesignal.com';
const APPWRITE_ENDPOINT = (process.env.APPWRITE_ENDPOINT ?? 'https://sgp.cloud.appwrite.io/v1').replace(/\/$/, '');
const APPWRITE_PROJECT_ID = process.env.APPWRITE_PROJECT_ID ?? '6b0ac5eb00105ad0844a';
const APPWRITE_DATABASE = process.env.APPWRITE_DATABASE ?? 'camiguin_db';

function onesignalConfig() {
  const appId = process.env.ONESIGNAL_APP_ID;
  const restApiKey = process.env.ONESIGNAL_REST_API_KEY;
  if (!appId || !restApiKey) {
    throw new Error('ONESIGNAL_APP_ID and ONESIGNAL_REST_API_KEY are required');
  }
  return { appId, restApiKey };
}

async function appwriteHeaders() {
  const apiKey = process.env.APPWRITE_API_KEY;
  if (!apiKey) return null;
  return {
    'X-Appwrite-Key': apiKey,
    'X-Appwrite-Project': APPWRITE_PROJECT_ID,
    'X-Appwrite-Response-Format': '1.7.0',
  };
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

async function findCollection(headers, name) {
  if (!headers) return null;
  try {
    const response = await fetch(`${APPWRITE_ENDPOINT}/databases/${APPWRITE_DATABASE}/collections`, {
      headers,
    });
    if (!response.ok) return null;
    const data = await response.json();
    return data.collections?.find((c) => c.name === name) ?? null;
  } catch {
    return null;
  }
}

async function listDocuments(headers, collectionId, queries = []) {
  if (!headers || !collectionId) return [];
  try {
    const url = new URL(`${APPWRITE_ENDPOINT}/databases/${APPWRITE_DATABASE}/collections/${collectionId}/documents`);
    if (queries.length > 0) {
      url.searchParams.set('queries', JSON.stringify(queries));
    }
    const response = await fetch(url.toString(), { headers });
    if (!response.ok) return [];
    const data = await response.json();
    return data.documents ?? [];
  } catch {
    return [];
  }
}

async function getFavoritedUsers(productId, log) {
  const headers = await appwriteHeaders();
  if (!headers) return [];

  try {
    // Find the favorites collection
    const favCollection = await findCollection(headers, 'favorites');
    if (!favCollection) {
      log('No favorites collection found');
      return [];
    }

    // Query for all favorites of this product
    const queries = [
      {
        method: 'equal',
        attribute: 'productId',
        values: [productId],
      },
    ];

    const docs = await listDocuments(headers, favCollection.$id, queries);
    const userIds = new Set();
    docs.forEach((doc) => {
      if (doc.userId) userIds.add(doc.userId);
    });
    return Array.from(userIds);
  } catch (err) {
    log('Error fetching favorited users:', err);
    return [];
  }
}

async function isRestockAlertEnabled(userId, productId, log) {
  const headers = await appwriteHeaders();
  if (!headers) return true;

  try {
    const prefsCollection = await findCollection(headers, 'restock_preferences');
    if (!prefsCollection) {
      // Default to enabled if no collection exists
      return true;
    }

    const queries = [
      {
        method: 'equal',
        attribute: 'userId',
        values: [userId],
      },
      {
        method: 'equal',
        attribute: 'productId',
        values: [productId],
      },
    ];

    const docs = await listDocuments(headers, prefsCollection.$id, queries);
    if (docs.length > 0) {
      return docs[0].enabled !== false;
    }
    return true; // Default to enabled
  } catch (err) {
    log('Error checking restock prefs:', err);
    return true;
  }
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

    const { event, targetUserId, orderId, buyerName, orderStatus, threadId, message, productId, productTitle } = body;

    if (event === 'restock_alert') {
      // Fan-out to all users who favorited this product and have alerts enabled
      if (!productId || !productTitle) {
        return res.json({ error: 'productId and productTitle are required for restock_alert' }, 400);
      }

      const favoritedUserIds = await getFavoritedUsers(productId, log);
      log(`Found ${favoritedUserIds.length} users who favorited product ${productId}`);

      let sentCount = 0;
      for (const userId of favoritedUserIds) {
        const alertsEnabled = await isRestockAlertEnabled(userId, productId, log);
        if (!alertsEnabled) {
          log(`User ${userId} has restock alerts disabled for ${productId}`);
          continue;
        }

        try {
          await sendPush({
            externalIds: [userId],
            title: 'Camiguin Market',
            body: `${productTitle} is back in stock!`,
            data: { productId, type: 'restock_alert' },
          });
          log(`Push sent: restock_alert to ${userId}`);
          sentCount++;
        } catch (pushErr) {
          log(`Failed to send push to ${userId}: ${pushErr.message}`);
        }
      }

      log(`Restock alert fan-out: ${sentCount}/${favoritedUserIds.length} notifications sent`);
      return res.json({ success: true, event: 'restock_alert', sentCount, total: favoritedUserIds.length });
    }

    // Existing event handling (new_order, order_status_changed, chat_message)
    if (!targetUserId) {
      return res.json({ error: 'targetUserId is required for this event' }, 400);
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