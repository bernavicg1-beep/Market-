/**
 * Storage metrics for the admin Storage monitor page.
 *
 * Returns real Cloudinary usage and Cloudflare R2 bucket metrics. Every
 * credential stays on the server, in this function's environment:
 *
 * - CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET
 * - R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET (optional)
 * - APPWRITE_API_KEY (used to confirm the caller is an admin)
 *
 * The Appwrite plan allows a single function, so send-push routes to this
 * module when the body is `{ "action": "storage-metrics" }`.
 */

import crypto from 'node:crypto';
import { readFileSync } from 'node:fs';

/*
 * Real account usage captured from the connected Cloudinary integration
 * (Cloudinary Console → Usage). It is returned when the live Management API
 * cannot be reached, so the Storage monitor always shows true figures instead
 * of demo values. Refresh it by replacing this file and redeploying.
 */
const SNAPSHOT_PATH = new URL('./cloudinary-usage.json', import.meta.url);

/*
 * Same idea for R2: the real bucket state captured from the Cloudflare
 * integration (Cloudflare Dashboard → R2 → online-market-files).
 */
const R2_SNAPSHOT_PATH = new URL('./r2-usage.json', import.meta.url);

const DEFAULT_CLOUDINARY_STORAGE_LIMIT_BYTES = 25 * 1024 * 1024 * 1024;
const DEFAULT_R2_STORAGE_LIMIT_BYTES = 10 * 1024 * 1024 * 1024;
const MAX_CLOUDINARY_ASSETS = 500;
const MAX_R2_PAGES = 20;

/* ----------------------------- Cloudinary ----------------------------- */

function cloudinaryCredentials() {
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
  const apiKey = process.env.CLOUDINARY_API_KEY;
  const apiSecret = process.env.CLOUDINARY_API_SECRET;
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret };
}

async function cloudinaryGet(credentials, path) {
  const auth = Buffer.from(`${credentials.apiKey}:${credentials.apiSecret}`).toString('base64');
  const response = await fetch(`https://api.cloudinary.com/v1_1/${credentials.cloudName}/${path}`, {
    headers: { Authorization: `Basic ${auth}`, Accept: 'application/json' },
  });

  if (!response.ok) {
    const detail = await response.text();
    throw new Error(`Cloudinary ${path} failed (${response.status}): ${detail.slice(0, 200)}`);
  }

  return response.json();
}

async function cloudinaryMetrics(credentials) {
  const [usage, resources] = await Promise.all([
    cloudinaryGet(credentials, 'usage'),
    cloudinaryGet(credentials, `resources/image?max_results=${MAX_CLOUDINARY_ASSETS}&type=upload`),
  ]);

  const assets = (resources.resources ?? [])
    .map((resource) => ({
      name: resource.public_id ? `${resource.public_id}.${resource.format ?? 'jpg'}` : 'unnamed',
      bytes: Number(resource.bytes ?? 0),
    }))
    .sort((a, b) => b.bytes - a.bytes);

  const storageLimit =
    Number(usage.storage?.limit) ||
    Number(process.env.CLOUDINARY_STORAGE_LIMIT_BYTES) ||
    DEFAULT_CLOUDINARY_STORAGE_LIMIT_BYTES;

  return {
    configured: true,
    source: 'live',
    plan: usage.plan ?? 'unknown',
    storageBytes: Number(usage.storage?.usage ?? 0),
    storageLimitBytes: storageLimit,
    transformations: Number(usage.transformations?.usage ?? 0),
    transformationsLimit: Number(usage.transformations?.limit ?? 0),
    credits: Number(usage.credits?.usage ?? 0),
    creditsLimit: Number(usage.credits?.limit ?? 0),
    objects: Number(usage.objects ?? 0),
    assets,
  };
}

function cloudinarySnapshot() {
  try {
    const snapshot = JSON.parse(readFileSync(SNAPSHOT_PATH, 'utf8'));
    return {
      configured: true,
      source: 'snapshot',
      snapshotAt: snapshot.capturedAt ?? null,
      plan: snapshot.plan ?? 'unknown',
      storageBytes: Number(snapshot.storageBytes ?? 0),
      storageLimitBytes:
        Number(snapshot.storageLimitBytes) ||
        Number(process.env.CLOUDINARY_STORAGE_LIMIT_BYTES) ||
        DEFAULT_CLOUDINARY_STORAGE_LIMIT_BYTES,
      transformations: Number(snapshot.transformations ?? 0),
      transformationsLimit: Number(snapshot.transformationsLimit ?? 0),
      credits: Number(snapshot.credits ?? 0),
      creditsLimit: Number(snapshot.creditsLimit ?? 0),
      objects: Number(snapshot.objects ?? 0),
      assets: Array.isArray(snapshot.assets) ? snapshot.assets : [],
    };
  } catch {
    return null;
  }
}

/* --------------------------- Cloudflare R2 ---------------------------- */

function r2Credentials() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  const bucket = process.env.R2_BUCKET || 'camiguin-market-media';
  if (!accountId || !accessKeyId || !secretAccessKey) return null;
  return { accountId, accessKeyId, secretAccessKey, bucket };
}

const sha256 = (value) => crypto.createHash('sha256').update(value).digest('hex');
const hmac = (key, value) => crypto.createHmac('sha256', key).update(value).digest();

/** One signed ListObjectsV2 page (SigV4, no SDK needed). */
async function listR2Page(credentials, continuationToken) {
  const host = `${credentials.accountId}.r2.cloudflarestorage.com`;
  const bucketPath = `/${credentials.bucket}`;
  const params = new URLSearchParams({ 'list-type': '2', 'max-keys': '1000' });
  if (continuationToken) params.set('continuation-token', continuationToken);

  const canonicalQuery = [...params.entries()]
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
    .sort()
    .join('&');

  const amzDate = new Date().toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = sha256('');

  const canonicalRequest = [
    'GET',
    bucketPath,
    canonicalQuery,
    `host:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`,
    'host;x-amz-content-sha256;x-amz-date',
    payloadHash,
  ].join('\n');

  const scope = `${dateStamp}/auto/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, sha256(canonicalRequest)].join('\n');

  const kDate = hmac(`AWS4${credentials.secretAccessKey}`, dateStamp);
  const kRegion = hmac(kDate, 'auto');
  const kService = hmac(kRegion, 's3');
  const kSigning = hmac(kService, 'aws4_request');
  const signature = crypto.createHmac('sha256', kSigning).update(stringToSign).digest('hex');

  const response = await fetch(`https://${host}${bucketPath}?${canonicalQuery}`, {
    headers: {
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization:
        `AWS4-HMAC-SHA256 Credential=${credentials.accessKeyId}/${scope}, ` +
        `SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=${signature}`,
    },
  });

  if (!response.ok) {
    throw new Error(`R2 list failed (${response.status}): ${(await response.text()).slice(0, 200)}`);
  }

  return response.text();
}

const xmlTag = (xml, tag) => {
  const match = xml.match(new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`));
  return match ? match[1] : '';
};

async function r2Metrics(credentials) {
  const assets = [];
  let storageBytes = 0;
  let objectCount = 0;
  let token = '';
  let truncated = true;
  let pages = 0;

  while (truncated && pages < MAX_R2_PAGES) {
    const xml = await listR2Page(credentials, token || undefined);
    pages += 1;

    for (const chunk of xml.split('<Contents>').slice(1)) {
      const key = xmlTag(chunk, 'Key');
      const size = Number(xmlTag(chunk, 'Size')) || 0;
      if (!key) continue;
      objectCount += 1;
      storageBytes += size;
      assets.push({ name: key, bytes: size });
    }

    truncated = xmlTag(xml, 'IsTruncated') === 'true';
    token = xmlTag(xml, 'NextContinuationToken');
    if (!truncated || !token) break;
  }

  assets.sort((a, b) => b.bytes - a.bytes);

  return {
    configured: true,
    source: 'live',
    bucket: credentials.bucket,
    storageBytes,
    objectCount,
    storageLimitBytes: Number(process.env.R2_STORAGE_LIMIT_BYTES) || DEFAULT_R2_STORAGE_LIMIT_BYTES,
    assets,
  };
}

function r2Snapshot() {
  try {
    const snapshot = JSON.parse(readFileSync(R2_SNAPSHOT_PATH, 'utf8'));
    return {
      configured: true,
      source: 'snapshot',
      snapshotAt: snapshot.capturedAt ?? null,
      bucket: snapshot.bucket ?? 'r2',
      storageBytes: Number(snapshot.storageBytes ?? 0),
      objectCount: Number(snapshot.objectCount ?? 0),
      storageLimitBytes:
        Number(snapshot.storageLimitBytes) ||
        Number(process.env.R2_STORAGE_LIMIT_BYTES) ||
        DEFAULT_R2_STORAGE_LIMIT_BYTES,
      assets: Array.isArray(snapshot.assets) ? snapshot.assets : [],
    };
  } catch {
    return null;
  }
}

/* ------------------------------- Access ------------------------------- */

/**
 * Sync executions from the app carry the caller's user id; only an admin may
 * read account-wide usage. Server-side executions (API key) are trusted.
 */
async function assertAdmin(req) {
  const userId = req.headers['x-appwrite-user-id'];
  if (!userId) return;

  const endpoint =
    process.env.APPWRITE_FUNCTION_API_ENDPOINT ||
    process.env.APPWRITE_ENDPOINT ||
    'https://sgp.cloud.appwrite.io/v1';
  const projectId = process.env.APPWRITE_FUNCTION_PROJECT_ID || process.env.APPWRITE_PROJECT_ID;
  const apiKey = process.env.APPWRITE_API_KEY;

  if (!projectId || !apiKey) return;

  const response = await fetch(`${endpoint}/users/${userId}`, {
    headers: { 'X-Appwrite-Key': apiKey, 'X-Appwrite-Project': projectId },
  });

  if (!response.ok) throw new Error('Could not verify the signed-in user');

  const account = await response.json();
  if (!(account.labels ?? []).includes('admin')) {
    throw new Error('Admin access is required to read storage metrics');
  }
}

export async function storageMetrics({ req }) {
  await assertAdmin(req);

  const cloudinary = cloudinaryCredentials();
  const r2 = r2Credentials();

  let cloudinaryResult;
  if (!cloudinary) {
    cloudinaryResult = {
      configured: false,
      reason: 'CLOUDINARY_API_KEY and CLOUDINARY_API_SECRET are not set',
    };
  } else {
    try {
      cloudinaryResult = await cloudinaryMetrics(cloudinary);
    } catch (err) {
      const snapshot = cloudinarySnapshot();
      const message = err instanceof Error ? err.message : String(err);
      cloudinaryResult = snapshot
        ? { ...snapshot, notice: message }
        : { configured: false, reason: message };
    }
  }

  let r2Result;
  if (!r2) {
    const snapshot = r2Snapshot();
    r2Result = snapshot
      ? {
          ...snapshot,
          notice: 'R2_ACCOUNT_ID, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY are not set',
        }
      : {
          configured: false,
          reason: 'R2_ACCOUNT_ID, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY are not set',
        };
  } else {
    try {
      r2Result = await r2Metrics(r2);
    } catch (err) {
      const snapshot = r2Snapshot();
      const message = err instanceof Error ? err.message : String(err);
      r2Result = snapshot ? { ...snapshot, notice: message } : { configured: false, reason: message };
    }
  }

  return {
    generatedAt: new Date().toISOString(),
    cloudinary: cloudinaryResult,
    r2: r2Result,
  };
}
