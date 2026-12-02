/**
 * Deploy the shared Appwrite Function (id `send-push`, which also serves the
 * `{ action: 'storage-metrics' }` route — the plan allows one function).
 *
 * Reads credentials from the environment — never hardcode secrets:
 *   APPWRITE_API_KEY                 (Functions: write)
 *   VITE_CLOUDINARY_CLOUD_NAME       (public cloud name)
 *   CLOUDINARY_API_KEY               (server-only)
 *   CLOUDINARY_API_SECRET            (server-only)
 *   R2_ACCOUNT_ID / R2_ACCESS_KEY_ID / R2_SECRET_ACCESS_KEY / R2_BUCKET  (optional)
 *   ONESIGNAL_APP_ID / ONESIGNAL_REST_API_KEY  (push notifications)
 *
 * Usage:  set -a && source .env.local && set +a && node scripts/deploy-storage-metrics.mjs
 */

import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const endpoint = (process.env.APPWRITE_ENDPOINT ?? 'https://sgp.cloud.appwrite.io/v1').replace(/\/$/, '');
const projectId = process.env.APPWRITE_PROJECT_ID ?? '6b0ac5eb00105ad0844a';
const apiKey = process.env.APPWRITE_API_KEY;
const functionId = 'send-push';
const runtime = process.env.STORAGE_METRICS_RUNTIME ?? 'node-20.0';

const here = path.dirname(fileURLToPath(import.meta.url));
const sourceDir = path.join(here, '..', 'appwrite', 'functions', functionId);

const requiredVars = {
  CLOUDINARY_CLOUD_NAME: process.env.VITE_CLOUDINARY_CLOUD_NAME ?? process.env.CLOUDINARY_CLOUD_NAME,
  CLOUDINARY_API_KEY: process.env.CLOUDINARY_API_KEY,
  CLOUDINARY_API_SECRET: process.env.CLOUDINARY_API_SECRET,
  APPWRITE_API_KEY: apiKey,
  ONESIGNAL_APP_ID: process.env.ONESIGNAL_APP_ID,
  ONESIGNAL_REST_API_KEY: process.env.ONESIGNAL_REST_API_KEY,
};

const optionalVars = {
  R2_ACCOUNT_ID: process.env.R2_ACCOUNT_ID,
  R2_ACCESS_KEY_ID: process.env.R2_ACCESS_KEY_ID,
  R2_SECRET_ACCESS_KEY: process.env.R2_SECRET_ACCESS_KEY,
  R2_BUCKET: process.env.R2_BUCKET,
  R2_STORAGE_LIMIT_BYTES: process.env.R2_STORAGE_LIMIT_BYTES,
  CLOUDINARY_STORAGE_LIMIT_BYTES: process.env.CLOUDINARY_STORAGE_LIMIT_BYTES,
};

if (!apiKey) {
  console.error('APPWRITE_API_KEY is required.');
  process.exit(1);
}

if (!optionalVars.R2_ACCOUNT_ID || !optionalVars.R2_ACCESS_KEY_ID || !optionalVars.R2_SECRET_ACCESS_KEY) {
  console.warn('⚠️  R2 credentials not found — Storage monitor will show snapshot/fallback mode.');
}

const headers = {
  'X-Appwrite-Key': apiKey,
  'X-Appwrite-Project': projectId,
  'X-Appwrite-Response-Format': '1.7.0',
};

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function api(pathname, options = {}) {
  const response = await fetch(`${endpoint}${pathname}`, { ...options, headers: { ...headers, ...(options.headers ?? {}) } });
  const text = await response.text();
  let body = null;
  try { body = text ? JSON.parse(text) : null; } catch { body = { raw: text.slice(0, 300) }; }
  if (!response.ok) {
    const error = new Error(`${options.method ?? 'GET'} ${pathname} failed (${response.status}): ${body?.message ?? text.slice(0, 200)}`);
    error.status = response.status;
    throw error;
  }
  return body;
}

async function ensureFunction() {
  try {
    const existing = await api(`/functions/${functionId}`);
    console.log(`Function ${functionId} already exists (${existing.runtime}).`);
    return existing;
  } catch (error) {
    if (error.status !== 404) throw error;
  }

  const created = await api('/functions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      functionId,
      name: 'Push and storage metrics',
      runtime,
      execute: ['users'],
      entrypoint: 'index.js',
      scopes: ['users.read'],
      timeout: 30,
      enabled: true,
      logging: true,
    }),
  });
  console.log(`Created function ${functionId} (${runtime}).`);
  return created;
}

async function syncVariables() {
  const existing = await api(`/functions/${functionId}/variables`);
  const byKey = new Map(existing.variables.map((v) => [v.key, v]));

  for (const [key, value] of Object.entries({ ...requiredVars, ...optionalVars })) {
    if (!value) {
      if (requiredVars[key]) console.warn(`- ${key} is missing, skipped.`);
      continue;
    }

    const current = byKey.get(key);
    if (current) {
      await api(`/functions/${functionId}/variables/${current.$id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, value }),
      });
      console.log(`~ ${key} updated`);
    } else {
      await api(`/functions/${functionId}/variables`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, value }),
      });
      console.log(`+ ${key} added`);
    }
  }
}

async function deploy() {
  const temp = mkdtempSync(path.join(tmpdir(), 'storage-metrics-'));
  const archive = path.join(temp, 'code.tar.gz');
  try {
    execFileSync('tar', ['-czf', archive, '-C', sourceDir, '.'], { stdio: 'inherit' });
  } catch (error) {
    console.error(`Could not package ${sourceDir}: ${error.message}`);
    process.exit(1);
  }

  const form = new FormData();
  form.append('entrypoint', 'index.js');
  form.append('activate', 'true');
  form.append('code', new Blob([await (await import('node:fs/promises')).readFile(archive)]), 'code.tar.gz');

  const deployment = await api(`/functions/${functionId}/deployments`, { method: 'POST', body: form });
  console.log(`Deployment ${deployment.$id} started (${Math.round(statSync(archive).size / 1024)} KB).`);

  let status = deployment.status;
  for (let attempt = 0; attempt < 60 && !['ready', 'failed', 'canceled'].includes(status); attempt += 1) {
    await sleep(5000);
    const current = await api(`/functions/${functionId}/deployments/${deployment.$id}`);
    status = current.status;
    process.stdout.write(`\r  status: ${status}   `);
  }
  console.log('');

  rmSync(temp, { recursive: true, force: true });

  if (status !== 'ready') {
    const logs = await api(`/functions/${functionId}/deployments/${deployment.$id}/builds`).catch(() => null);
    console.error(`Deployment ended as "${status}".`);
    if (logs) console.error(JSON.stringify(logs, null, 2).slice(0, 2000));
    process.exit(1);
  }

  console.log(`Function ${functionId} deployed and active.`);
}

await ensureFunction();
await syncVariables();
await deploy();
