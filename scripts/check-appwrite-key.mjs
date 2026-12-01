#!/usr/bin/env node
/**
 * Appwrite API-key capability check for Camiguin Online Market.
 *
 * Answers one question: which of the scopes this project needs does the key in
 * `.env` (APPWRITE_API_KEY) actually grant right now?
 *
 * It never prints the key — only a short fingerprint so you can tell whether the
 * value in `.env` changed after swapping keys in the Appwrite Console.
 *
 *   npm run check:appwrite-key
 */
import 'dotenv/config';
import { createHash } from 'node:crypto';

const endpoint = (process.env.APPWRITE_ENDPOINT || '').trim().replace(/\/+$/, '');
const projectId = (process.env.APPWRITE_PROJECT_ID || '').trim();
const apiKey = (process.env.APPWRITE_API_KEY || '').trim();
const databaseId = (process.env.APPWRITE_DATABASE_ID || '').trim();

const symbols = { ok: '✓', bad: '✗', info: '·', warn: '!' };

function fail(message) {
  console.error(`${symbols.bad} ${message}`);
  process.exit(1);
}

if (!endpoint) fail('APPWRITE_ENDPOINT is missing from .env');
if (!projectId) fail('APPWRITE_PROJECT_ID is missing from .env');
if (!apiKey) fail('APPWRITE_API_KEY is missing from .env');
if (!databaseId) fail('APPWRITE_DATABASE_ID is missing from .env');

const fingerprint = createHash('sha256').update(apiKey).digest('hex').slice(0, 12);

/**
 * @param {'GET'|'POST'} method
 * @param {string} path
 */
async function call(method, path) {
  const res = await fetch(`${endpoint}${path}`, {
    method,
    headers: {
      'X-Appwrite-Project': projectId,
      'X-Appwrite-Key': apiKey,
      'Content-Type': 'application/json',
    },
    body: method === 'POST' ? '{}' : undefined,
  });
  const text = await res.text();
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = { message: text.slice(0, 120) };
  }
  return { status: res.status, body };
}

/** @returns {{ scope: string, ok: boolean, detail: string }} */
function verdict(label, result, scope) {
  const missing = typeof result.body?.message === 'string' && result.body.message.includes('missing scopes');
  // A 400 from a deliberately empty/filtered probe means the request reached
  // validation, so the scope is granted; only "missing scopes" 401s mean no access.
  const ok = !missing && (result.status < 400 || result.status === 400);
  return {
    label,
    scope,
    ok,
    detail: missing ? 'scope not granted' : `${result.status} ${result.body?.type ?? result.body?.message ?? ''}`.trim(),
  };
}

const checks = [];

// Auth service (verified working today).
checks.push(verdict('users.read', await call('GET', '/users?total=true'), 'users.read'));
checks.push(verdict('users.write', await call('POST', '/users'), 'users.write'));

// Legacy Databases service — the one `camiguin-market` lives on.
const database = await call('GET', `/databases/${databaseId}`);
checks.push(verdict('databases.read', database, 'databases.read'));
const collections = await call('GET', `/databases/${databaseId}/collections`);
checks.push(verdict('collections.read (legacy)', collections, 'databases.read'));
const legacyDocuments = await call(
  'GET',
  `/databases/${databaseId}/collections/categories/documents`,
);
checks.push(verdict('documents.read (legacy)', legacyDocuments, 'documents.read'));
checks.push(
  verdict(
    'documents.write (legacy)',
    await call('POST', `/databases/${databaseId}/collections/categories/documents`),
    'documents.write',
  ),
);

// New DocumentsDB service — only useful if the database was created as DocumentsDB.
checks.push(verdict('documentsdb.read', await call('GET', '/documentsdb'), 'documentsdb.read'));

// Optional: lets a key list/rotate other keys.
checks.push(verdict('keys.read (optional)', await call('GET', '/project/keys'), 'keys.read'));

const databaseType = database.body?.type ?? 'unknown';

console.log('');
console.log('Appwrite key capability check');
console.log(`  endpoint  ${endpoint}`);
console.log(`  project   ${projectId}`);
console.log(`  database  ${databaseId} (type: ${databaseType})`);
console.log(`  key       sha256:${fingerprint}… (${apiKey.length} chars)`);
console.log('');

for (const check of checks) {
  const symbol = check.ok ? symbols.ok : symbols.bad;
  console.log(`  ${symbol} ${check.label.padEnd(26)} ${check.detail}`);
}

// If the key may list keys, show which other keys hold document scopes.
const canListKeys = checks.find((c) => c.scope === 'keys.read')?.ok;
if (canListKeys) {
  const listed = await call('GET', '/project/keys');
  if (Array.isArray(listed.body?.keys)) {
    console.log('\n  Keys in this project (name · scope count · document scopes):');
    for (const key of listed.body.keys) {
      const scopes = Array.isArray(key.scopes) ? key.scopes : [];
      const docs = scopes.filter((s) => s === 'documents.read' || s === 'documents.write');
      console.log(
        `    ${symbols.info} ${String(key.name).padEnd(20)} ${String(scopes.length).padStart(4)} scopes  ${
          docs.length ? docs.join(', ') : 'no documents.read/write'
        }`,
      );
    }
  }
} else {
  console.log(
    `\n  ${symbols.info} Tip: grant keys.read to this key to also list every key in the project and the` +
      '\n    document scopes each one holds.',
  );
}

const documentsOk = checks.find((c) => c.label.startsWith('documents.read'))?.ok;
console.log('');
if (documentsOk) {
  console.log(`${symbols.ok} The key can read legacy documents — the API key is fully usable for seeding scripts.`);
} else if (databaseType === 'legacy') {
  console.log(
    `${symbols.warn} The key cannot read legacy documents. Appwrite 2.x no longer grants documents.read/write;\n` +
      '  scripts fall back to an admin user JWT (label:admin), which is already wired up in setup-appwrite.mjs.\n' +
      '  A key only gains document access if the database is migrated to DocumentsDB (documentsdb.* scopes).',
  );
} else {
  console.log(`${symbols.bad} Document access is blocked for this key.`);
}
console.log('');
