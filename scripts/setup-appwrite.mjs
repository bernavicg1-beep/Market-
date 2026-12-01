#!/usr/bin/env node
// @ts-check
/**
 * Appwrite provisioning for Camiguin Online Market — Part 3.
 *
 *   npm run setup:appwrite          apply the schema (idempotent, additive)
 *   npm run setup:appwrite:dry      print the plan without touching Appwrite
 *   node scripts/setup-appwrite.mjs --only=users,products
 *   node scripts/setup-appwrite.mjs --skip-seed
 *   node scripts/setup-appwrite.mjs --wait-timeout=240
 *
 * Safety rules baked in:
 * - Never deletes or renames collections, attributes or indexes.
 * - Skips anything that already exists, so re-running is safe.
 * - Secrets are read from .env and never printed.
 */

import { Client, Databases, Users, Query, AppwriteException } from 'node-appwrite';
import { loadEnv, optional } from '../src/lib/env.mjs';
import {
  COLLECTIONS,
  DEFAULT_DATABASE_ID,
  SCHEMA_VERSION,
  buildCollectionPermissions,
} from './appwrite-schema.mjs';

loadEnv();

const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const skipSeed = args.includes('--skip-seed');
const onlyArg = args.find((arg) => arg.startsWith('--only='));
const timeoutArg = args.find((arg) => arg.startsWith('--wait-timeout='));
const only = onlyArg
  ? onlyArg
      .slice('--only='.length)
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean)
  : null;
const waitTimeoutMs = Number(timeoutArg?.split('=')[1] ?? 180) * 1000;

const databaseId = optional('APPWRITE_DATABASE_ID', DEFAULT_DATABASE_ID);
const adminTeamId = optional('APP_ADMIN_TEAM_ID', '');
const adminLabel = optional('APP_ADMIN_LABEL', '');
const adminRole = optional('APP_ADMIN_LABEL', 'admin');

const symbols = { add: '+', skip: '=', ok: '✓', warn: '!', fail: '✗', info: '·' };
const counts = { created: 0, skipped: 0, blocked: 0, failed: 0 };
const warnings = [];

/** @param {string} symbol @param {string} message */
const log = (symbol, message) => console.log(`${symbol} ${message}`);
const section = (/** @type {string} */ title) => console.log(`\n${title}`);

const sleep = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms));

const isNotFound = (/** @type {unknown} */ error) =>
  error instanceof AppwriteException ? error.code === 404 : false;
const isConflict = (/** @type {unknown} */ error) =>
  error instanceof AppwriteException ? error.code === 409 : false;

function fail(message, error) {
  counts.failed += 1;
  log(symbols.fail, message);
  if (error) {
    const detail = error instanceof AppwriteException ? `${error.code ?? ''} ${error.message}` : String(error);
    console.error(`   ${detail}`);
  }
}

/* ------------------------------------------------------------------ */
/* Plan / dry run                                                      */
/* ------------------------------------------------------------------ */

function printPlan() {
  console.log('Camiguin Online Market — Appwrite schema plan');
  console.log(`schema version : ${SCHEMA_VERSION}`);
  console.log(`database       : ${databaseId}`);
  console.log(`endpoint       : ${optional('APPWRITE_ENDPOINT') ? 'set' : 'MISSING'} (value hidden)`);
  console.log(`project id     : ${optional('APPWRITE_PROJECT_ID') ? 'set' : 'MISSING'} (value hidden)`);
  console.log(`api key        : ${optional('APPWRITE_API_KEY') ? 'set' : 'MISSING'} (value hidden)`);
  console.log(
    `admin access   : ${adminTeamId ? 'team role' : adminLabel ? `user label "${adminLabel}"` : 'API key only (set APP_ADMIN_TEAM_ID or APP_ADMIN_LABEL)'}`,
  );
  console.log(`mode           : ${dryRun ? 'DRY RUN — no changes' : 'APPLY'}`);
  if (only) console.log(`filter         : ${only.join(', ')}`);

  const selected = COLLECTIONS.filter((collection) => !only || only.includes(collection.id));
  let attributes = 0;
  let indexes = 0;
  let seeds = 0;

  for (const collection of selected) {
    console.log(`\n  ${collection.id} — ${collection.name}  (read: ${collection.read})`);
    for (const attribute of collection.attributes) {
      const flags = [attribute.required ? 'required' : 'optional'];
      if (attribute.array) flags.push('array');
      if (attribute.default !== undefined) flags.push(`default=${attribute.default}`);
      if (attribute.type === 'enum') flags.push(attribute.elements?.join('|') ?? '');
      console.log(`    ${symbols.info} ${attribute.type.padEnd(8)} ${attribute.key}  ${flags.join(', ')}`);
      attributes += 1;
    }
    for (const index of collection.indexes) {
      console.log(`    ${symbols.info} index ${index.type.padEnd(8)} ${index.key} (${index.attributes.join(', ')})`);
      indexes += 1;
    }
    if (collection.seed?.length && !skipSeed) {
      console.log(`    ${symbols.info} seed ${collection.seed.length} documents (${collection.seed.map((doc) => doc.id).join(', ')})`);
      seeds += collection.seed.length;
    }
  }

  console.log(
    `\nTotals: ${selected.length} collections, ${attributes} attributes, ${indexes} indexes, ${seeds} seed documents.`,
  );
  if (!adminTeamId && !adminLabel) {
    console.log(
      `${symbols.warn} Neither APP_ADMIN_TEAM_ID nor APP_ADMIN_LABEL is set: admin moderation will rely on the API key.`,
    );
  }
  if (!dryRun) console.log('\nRe-run with --dry-run to preview without changes.');
}

/* ------------------------------------------------------------------ */
/* Appwrite helpers                                                    */
/* ------------------------------------------------------------------ */

/** @param {Databases} databases */
async function ensureDatabase(databases) {
  try {
    const existing = await databases.get({ databaseId });
    log(symbols.skip, `database "${databaseId}" already exists (${existing.name})`);
    counts.skipped += 1;
    return;
  } catch (error) {
    if (!isNotFound(error)) throw error;
  }

  await databases.create({ databaseId, name: 'Camiguin Market', enabled: true });
  log(symbols.add, `database "${databaseId}" created`);
  counts.created += 1;
}

/** @param {Databases} databases @param {import('./appwrite-schema.mjs').CollectionDef} collection */
async function ensureCollection(databases, collection) {
  const permissions = buildCollectionPermissions(collection, { adminTeamId, adminRole, adminLabel });

  try {
    const existing = await databases.getCollection({ databaseId, collectionId: collection.id });
    log(symbols.skip, `collection "${collection.id}" exists (${existing.attributes.length} attributes, ${existing.indexes.length} indexes)`);
    if (!existing.documentSecurity) {
      warnings.push(
        `collection "${collection.id}" has documentSecurity=false; owner-level permissions will not apply. Enable it in the console.`,
      );
      log(symbols.warn, `collection "${collection.id}" has documentSecurity disabled`);
    }

    // Additive permission convergence: only ever add what the definition asks
    // for, never remove an existing grant, so a running app cannot be locked out.
    const livePermissions = existing.$permissions ?? existing.permissions ?? [];
    const missing = permissions.filter((permission) => !livePermissions.includes(permission));
    if (missing.length > 0) {
      await databases.updateCollection({
        databaseId,
        collectionId: collection.id,
        name: existing.name,
        permissions: [...livePermissions, ...missing],
        documentSecurity: existing.documentSecurity,
        enabled: existing.enabled,
      });
      log(symbols.add, `  collection "${collection.id}" permissions extended: ${missing.join(' ')}`);
      counts.created += 1;
    }

    counts.skipped += 1;
    return;
  } catch (error) {
    if (!isNotFound(error)) throw error;
  }

  await databases.createCollection({
    databaseId,
    collectionId: collection.id,
    name: collection.name,
    permissions,
    documentSecurity: true,
    enabled: true,
  });
  log(symbols.add, `collection "${collection.id}" created (documentSecurity on, ${permissions.length} collection permissions)`);
  counts.created += 1;
}

/** @param {Databases} databases @param {string} collectionId @param {import('./appwrite-schema.mjs').AttributeDef} attribute */
async function createAttribute(databases, collectionId, attribute) {
  // Appwrite rejects a default on a required attribute (400). Required columns
  // are always written explicitly by the app, so no default is needed there.
  const fallback = attribute.required ? null : attribute.default ?? null;
  const base = {
    databaseId,
    collectionId,
    key: attribute.key,
    required: attribute.required,
    array: attribute.array ?? false,
    description: attribute.description,
  };

  switch (attribute.type) {
    case 'string':
      return databases.createStringAttribute({
        ...base,
        size: attribute.size ?? 255,
        xdefault: fallback,
      });
    case 'integer':
      return databases.createIntegerAttribute({
        ...base,
        min: attribute.min ?? null,
        max: attribute.max ?? null,
        xdefault: fallback,
      });
    case 'float':
      return databases.createFloatAttribute({
        ...base,
        min: attribute.min ?? null,
        max: attribute.max ?? null,
        xdefault: fallback,
      });
    case 'boolean':
      return databases.createBooleanAttribute({
        ...base,
        xdefault: fallback,
      });
    case 'datetime':
      return databases.createDatetimeAttribute({ ...base, xdefault: null });
    case 'enum':
      return databases.createEnumAttribute({
        ...base,
        elements: attribute.elements ?? [],
        xdefault: fallback,
      });
    case 'email':
      return databases.createEmailAttribute({ ...base, xdefault: fallback });
    case 'url':
      return databases.createUrlAttribute({ ...base, xdefault: null });
    default:
      throw new Error(`Unsupported attribute type: ${attribute.type}`);
  }
}

/** @param {Databases} databases @param {string} collectionId @param {string[]} keys */
async function waitForAttributes(databases, collectionId, keys) {
  const deadline = Date.now() + waitTimeoutMs;

  while (Date.now() < deadline) {
    const list = await databases.listAttributes({ databaseId, collectionId });
    /** @type {Map<string,string>} */
    const statuses = new Map(list.attributes.map((attribute) => [attribute.key, attribute.status]));
    const failed = keys.filter((key) => statuses.get(key) === 'failed');
    if (failed.length > 0) throw new Error(`Attributes failed to build: ${failed.join(', ')}`);
    const pending = keys.filter((key) => statuses.get(key) !== 'available');
    if (pending.length === 0) return;
    await sleep(1200);
  }

  throw new Error(`Timed out waiting for attributes: ${keys.join(', ')}`);
}

/**
 * Converge one existing attribute without deleting it:
 * - enum: add any missing allowed values (Appwrite reports enums as string + elements)
 * - default: move to the definition's default, only where the attribute is optional
 *   (Appwrite rejects a default on a required attribute)
 * Returns true when the attribute was updated.
 *
 * @param {Databases} databases
 * @param {import('./appwrite-schema.mjs').CollectionDef} collection
 * @param {import('./appwrite-schema.mjs').AttributeDef} attribute
 * @param {any} live
 */
async function convergeAttribute(databases, collection, attribute, live) {
  const liveElements = Array.isArray(live.elements) && live.elements.length > 0 ? live.elements : null;
  /** @type {string[]} */
  const changes = [];
  let nextElements = liveElements;

  if (attribute.type === 'enum' && nextElements && attribute.elements) {
    const missing = attribute.elements.filter((element) => !nextElements.includes(element));
    if (missing.length > 0) {
      nextElements = [...nextElements, ...missing];
      changes.push(`elements +${missing.join(', ')}`);
    }
  }

  const defaultApplies = attribute.default !== undefined && live.required === false;
  const defaultDiffers = defaultApplies && live.default !== attribute.default;
  if (defaultDiffers) {
    changes.push(`default ${JSON.stringify(live.default)} -> ${JSON.stringify(attribute.default)}`);
  }

  if (changes.length === 0) return false;

  const base = {
    databaseId,
    collectionId: collection.id,
    key: attribute.key,
    required: live.required,
  };
  const xdefault = defaultApplies ? attribute.default : live.default ?? null;

  switch (attribute.type) {
    case 'string':
      await databases.updateStringAttribute({
        ...base,
        xdefault,
        size: live.size ?? attribute.size ?? 255,
      });
      break;
    case 'integer':
      await databases.updateIntegerAttribute({
        ...base,
        xdefault,
        min: live.min ?? null,
        max: live.max ?? null,
      });
      break;
    case 'float':
      await databases.updateFloatAttribute({
        ...base,
        xdefault,
        min: live.min ?? null,
        max: live.max ?? null,
      });
      break;
    case 'boolean':
      await databases.updateBooleanAttribute({ ...base, xdefault });
      break;
    case 'enum':
      await databases.updateEnumAttribute({ ...base, elements: nextElements ?? [], xdefault });
      break;
    case 'email':
      await databases.updateEmailAttribute({ ...base, xdefault });
      break;
    case 'url':
      await databases.updateUrlAttribute({ ...base, xdefault });
      break;
    case 'datetime':
      // Datetime attributes have no default in Appwrite.
      return false;
    default:
      return false;
  }

  log(symbols.add, `  attribute ${collection.id}.${attribute.key} converged: ${changes.join('; ')}`);
  return true;
}

/** @param {Databases} databases @param {import('./appwrite-schema.mjs').CollectionDef} collection */
async function ensureAttributes(databases, collection) {
  const existing = await databases.listAttributes({ databaseId, collectionId: collection.id });
  const existingByKey = new Map(existing.attributes.map((attribute) => [attribute.key, attribute]));
  /** @type {string[]} */
  const createdKeys = [];

  for (const attribute of collection.attributes) {
    const live = existingByKey.get(attribute.key);

    if (live) {
      try {
        if (await convergeAttribute(databases, collection, attribute, live)) {
          counts.created += 1;
          continue;
        }
      } catch (error) {
        fail(`  attribute ${collection.id}.${attribute.key} could not be converged`, error);
        continue;
      }
      log(symbols.skip, `  attribute ${collection.id}.${attribute.key} exists`);
      counts.skipped += 1;
      continue;
    }
    try {
      await createAttribute(databases, collection.id, attribute);
      createdKeys.push(attribute.key);
      log(symbols.add, `  attribute ${collection.id}.${attribute.key} (${attribute.type}) created`);
      counts.created += 1;
    } catch (error) {
      if (isConflict(error)) {
        log(symbols.skip, `  attribute ${collection.id}.${attribute.key} already existed`);
        counts.skipped += 1;
      } else {
        fail(`  attribute ${collection.id}.${attribute.key} failed`, error);
      }
    }
  }

  if (createdKeys.length > 0) {
    await waitForAttributes(databases, collection.id, createdKeys);
    // Appwrite reports `available` slightly before the index DDL can see it.
    await sleep(800);
    log(symbols.ok, `  ${collection.id}: ${createdKeys.length} attributes available`);
  }
}

/**
 * Index creation races attribute provisioning, so retry the specific 400.
 * @param {Databases} databases
 * @param {import('./appwrite-schema.mjs').CollectionDef} collection
 * @param {import('./appwrite-schema.mjs').IndexDef} index
 */
async function createIndexWithRetry(databases, collection, index) {
  let lastError;
  for (let attempt = 1; attempt <= 4; attempt += 1) {
    try {
      return await databases.createIndex({
        databaseId,
        collectionId: collection.id,
        key: index.key,
        type: index.type,
        attributes: index.attributes,
        orders: index.orders,
        lengths: index.lengths,
      });
    } catch (error) {
      lastError = error;
      const message = error instanceof AppwriteException ? error.message : String(error);
      const retryable = error instanceof AppwriteException && error.code === 400 && /available state|could not be found|processing/i.test(message);
      if (!retryable || attempt === 4) throw error;
      log(symbols.info, `  index ${collection.id}.${index.key} waiting for attributes (attempt ${attempt}/4)`);
      await sleep(2000 * attempt);
    }
  }
  throw lastError;
}

/** @param {Databases} databases @param {string} collectionId @param {string[]} keys */
async function waitForIndexes(databases, collectionId, keys) {
  const deadline = Date.now() + waitTimeoutMs;

  while (Date.now() < deadline) {
    const list = await databases.listIndexes({ databaseId, collectionId });
    /** @type {Map<string,string>} */
    const statuses = new Map(list.indexes.map((index) => [index.key, index.status]));
    const failed = keys.filter((key) => statuses.get(key) === 'failed');
    if (failed.length > 0) throw new Error(`Indexes failed to build: ${failed.join(', ')}`);
    const pending = keys.filter((key) => statuses.get(key) !== 'available');
    if (pending.length === 0) return;
    await sleep(1200);
  }

  throw new Error(`Timed out waiting for indexes: ${keys.join(', ')}`);
}

/** @param {Databases} databases @param {import('./appwrite-schema.mjs').CollectionDef} collection */
async function ensureIndexes(databases, collection) {
  const existing = await databases.listIndexes({ databaseId, collectionId: collection.id });
  const existingKeys = new Set(existing.indexes.map((index) => index.key));
  /** @type {string[]} */
  const createdKeys = [];

  for (const index of collection.indexes) {
    if (existingKeys.has(index.key)) {
      log(symbols.skip, `  index ${collection.id}.${index.key} exists`);
      counts.skipped += 1;
      continue;
    }
    try {
      await createIndexWithRetry(databases, collection, index);
      createdKeys.push(index.key);
      log(symbols.add, `  index ${collection.id}.${index.key} (${index.type}) created`);
      counts.created += 1;
    } catch (error) {
      if (isConflict(error)) {
        log(symbols.skip, `  index ${collection.id}.${index.key} already existed`);
        counts.skipped += 1;
      } else {
        fail(`  index ${collection.id}.${index.key} failed`, error);
      }
    }
  }

  if (createdKeys.length > 0) {
    await waitForIndexes(databases, collection.id, createdKeys);
    log(symbols.ok, `  ${collection.id}: ${createdKeys.length} indexes available`);
  }
}

let documentScopeBlocked = false;

/** The API key needs documents.read/documents.write to touch documents. */
function isScopeError(/** @type {unknown} */ error) {
  return error instanceof AppwriteException && (error.code === 401 || error.code === 403);
}

function blockSeeding(/** @type {string} */ reason) {
  if (documentScopeBlocked) return;
  documentScopeBlocked = true;
  log(symbols.warn, `  seed blocked: ${reason}`);
  warnings.push(
    `Category seeding was skipped: ${reason}. Add documents.read/documents.write to the API key or an admin-labelled user in Appwrite Console, then re-run npm run setup:appwrite.`,
  );
}

/**
 * Appwrite 2.x no longer offers the legacy `documents.read`/`documents.write`
 * scopes in the Console, so API keys cannot touch rows of a legacy Databases
 * database. Fall back to a short-lived JWT of an admin-labelled user, where
 * the document permissions (and the `label:admin` role) decide access.
 */
let seedDatabases = null;
let jwtAttempted = false;

async function jwtSeedDatabases() {
  if (seedDatabases) return seedDatabases;
  if (jwtAttempted) throw new Error('JWT seeding client unavailable');
  jwtAttempted = true;

  const users = new Users(
    new Client()
      .setEndpoint(optional('APPWRITE_ENDPOINT'))
      .setProject(optional('APPWRITE_PROJECT_ID'))
      .setKey(optional('APPWRITE_API_KEY')),
  );
  const list = await users.list([Query.limit(100)]);
  const admin = list.users.find((user) => adminLabel && user.labels.includes(adminLabel)) ?? list.users[0];
  if (!admin) throw new Error('no user account exists to mint a seeding JWT for');

  const { jwt } = await users.createJWT({ userId: admin.$id });
  seedDatabases = new Databases(
    new Client()
      .setEndpoint(optional('APPWRITE_ENDPOINT'))
      .setProject(optional('APPWRITE_PROJECT_ID'))
      .setJWT(jwt),
  );
  log(symbols.info, `  seeding as ${admin.email} (session JWT; API key lacks legacy document scopes)`);
  return seedDatabases;
}

/** @template T @param {(databases: Databases) => Promise<T>} operation @param {Databases} databases @returns {Promise<T>} */
async function withSeedClient(operation, databases) {
  try {
    return await operation(databases);
  } catch (error) {
    if (!isScopeError(error)) throw error;
    const fallback = await jwtSeedDatabases();
    return await operation(fallback);
  }
}

/** @param {Databases} databases @param {import('./appwrite-schema.mjs').CollectionDef} collection */
async function seedCollection(databases, collection) {
  if (!collection.seed?.length || skipSeed) return;

  for (const document of collection.seed) {
    if (documentScopeBlocked) {
      counts.blocked += 1;
      continue;
    }
    try {
      await withSeedClient(
        (client) =>
          client.getDocument({
            databaseId,
            collectionId: collection.id,
            documentId: document.id,
          }),
        databases,
      );
      log(symbols.skip, `  seed ${collection.id}/${document.id} exists`);
      counts.skipped += 1;
    } catch (error) {
      if (isScopeError(error)) {
        blockSeeding('API key and admin JWT both lack document access');
        counts.blocked += 1;
        continue;
      }
      if (!isNotFound(error)) {
        fail(`  seed ${collection.id}/${document.id} could not be checked`, error);
        continue;
      }
      try {
        await withSeedClient(
          (client) =>
            client.createDocument({
              databaseId,
              collectionId: collection.id,
              documentId: document.id,
              data: document.data,
            }),
          databases,
        );
        log(symbols.add, `  seed ${collection.id}/${document.id} created`);
        counts.created += 1;
      } catch (seedError) {
        if (isScopeError(seedError)) {
          blockSeeding('API key and admin JWT both lack document access');
          counts.blocked += 1;
          continue;
        }
        fail(`  seed ${collection.id}/${document.id} failed`, seedError);
      }
    }
  }
}

/* ------------------------------------------------------------------ */
/* Entrypoint                                                          */
/* ------------------------------------------------------------------ */

async function main() {
  const missing = ['APPWRITE_ENDPOINT', 'APPWRITE_PROJECT_ID', 'APPWRITE_API_KEY'].filter(
    (name) => !process.env[name],
  );

  printPlan();

  if (dryRun) {
    if (missing.length > 0) {
      console.log(`\n${symbols.warn} Missing env vars for a real run: ${missing.join(', ')}`);
      console.log('  Add them to .env (never commit that file) and run npm run setup:appwrite.');
    }
    console.log('\nDry run complete — nothing was changed.');
    return;
  }

  if (missing.length > 0) {
    throw new Error(`Missing environment variable(s): ${missing.join(', ')}. Add them to .env first.`);
  }

  const selected = COLLECTIONS.filter((collection) => !only || only.includes(collection.id));
  if (only && selected.length !== only.length) {
    const unknown = only.filter((id) => !COLLECTIONS.some((collection) => collection.id === id));
    warnings.push(`Unknown collection id(s) ignored: ${unknown.join(', ')}`);
  }

  const client = new Client()
    .setEndpoint(optional('APPWRITE_ENDPOINT'))
    .setProject(optional('APPWRITE_PROJECT_ID'))
    .setKey(optional('APPWRITE_API_KEY'));
  const databases = new Databases(client);

  section('Database');
  await ensureDatabase(databases);

  for (const collection of selected) {
    section(`Collection: ${collection.id}`);
    try {
      await ensureCollection(databases, collection);
      await ensureAttributes(databases, collection);
      await ensureIndexes(databases, collection);
      await seedCollection(databases, collection);
    } catch (error) {
      fail(`collection "${collection.id}" failed`, error);
    }
  }

  console.log('\n' + '─'.repeat(56));
  console.log(
    `Done · created ${counts.created} · skipped ${counts.skipped} · blocked ${counts.blocked} · failed ${counts.failed} · schema ${SCHEMA_VERSION}`,
  );
  if (warnings.length > 0) {
    console.log('\nWarnings');
    warnings.forEach((warning) => console.log(`  ${symbols.warn} ${warning}`));
  }
  if (counts.failed > 0) {
    process.exitCode = 1;
    console.log('\nSome steps failed. Re-run the script after fixing the reported errors; existing items are skipped.');
  }
}

main().catch((error) => {
  console.error(`\n${symbols.fail} Provisioning stopped:`, error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
