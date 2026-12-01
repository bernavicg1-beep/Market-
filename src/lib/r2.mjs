/**
 * Cloudflare R2 helpers for original files and videos.
 *
 * The bucket is private by default, so the app never sees the R2 keys. Ask a
 * backend (a small API route or Appwrite Function) for a presigned PUT URL,
 * upload the file straight to R2 with it, then store the returned key on the
 * product document.
 */
import { randomUUID } from 'node:crypto';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { loadEnv, optional, required } from './env.mjs';

loadEnv();

export function r2Config() {
  required(['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY']);

  return {
    accountId: process.env.R2_ACCOUNT_ID,
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    bucket: optional('R2_BUCKET', 'camiguin-market-media'),
    publicBaseUrl: optional('R2_PUBLIC_BASE_URL').replace(/\/$/, ''),
    // Set R2_ENDPOINT only for local development / S3-compatible servers.
    endpoint: optional('R2_ENDPOINT'),
  };
}

export function createR2Client() {
  const { accountId, endpoint, accessKeyId, secretAccessKey } = r2Config();

  return new S3Client({
    region: 'auto',
    endpoint: endpoint || `https://${accountId}.r2.cloudflarestorage.com`,
    forcePathStyle: Boolean(endpoint),
    credentials: { accessKeyId, secretAccessKey },
    // Keep AWS SDK checksum params out of presigned URLs: the browser sends
    // the body after signing, so a precomputed checksum would not match.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });
}

/** Presigned PUT URL for a direct upload from the app. */
export async function createUploadUrl({ key, contentType = 'application/octet-stream', expiresIn = 900 } = {}) {
  if (!key) throw new Error('createUploadUrl needs a key');

  const { bucket } = r2Config();
  const command = new PutObjectCommand({ Bucket: bucket, Key: key, ContentType: contentType });

  return getSignedUrl(createR2Client(), command, { expiresIn });
}

/** Presigned GET URL, for buckets that are not public. */
export async function createDownloadUrl({ key, expiresIn = 3600 } = {}) {
  if (!key) throw new Error('createDownloadUrl needs a key');

  const { bucket } = r2Config();
  const command = new GetObjectCommand({ Bucket: bucket, Key: key });

  return getSignedUrl(createR2Client(), command, { expiresIn });
}

/** Public URL when R2_PUBLIC_BASE_URL (custom domain / r2.dev) is configured. */
export function publicUrl(key) {
  const { publicBaseUrl } = r2Config();
  return publicBaseUrl ? `${publicBaseUrl}/${key.replace(/^\//, '')}` : '';
}

/** Stable, collision-free object key, e.g. videos/<sellerId>/<uuid>-clip.mp4 */
export function mediaKey({ prefix = 'files', ownerId = '', filename = 'file' } = {}) {
  const safeName = filename
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(-80) || 'file';

  const parts = [prefix.replace(/^\/|\/$/g, ''), ownerId, `${randomUUID()}-${safeName}`];
  return parts.filter(Boolean).join('/');
}
