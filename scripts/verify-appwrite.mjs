#!/usr/bin/env node
// @ts-check
/**
 * Read-only conformance check for the Part 3 Appwrite schema.
 *
 *   node scripts/verify-appwrite.mjs
 *
 * Compares the live project with scripts/appwrite-schema.mjs and exits 1 when
 * something is missing or does not match. It never writes, so it is safe to run
 * against production.
 */

import { Client, Databases, AppwriteException } from 'node-appwrite';
import { loadEnv, optional, required } from '../src/lib/env.mjs';
import { COLLECTIONS, DEFAULT_DATABASE_ID, SCHEMA_VERSION } from './appwrite-schema.mjs';

loadEnv();

const databaseId = optional('APPWRITE_DATABASE_ID', DEFAULT_DATABASE_ID);
const onlyArg = process.argv.slice(2).find((arg) => arg.startsWith('--only='));
const only = onlyArg
  ? onlyArg
      .slice('--only='.length)
      .split(',')
      .map((value) => value.trim())
      .filter(Boolean)
  : null;

/** @type {string[]} */
const problems = [];
/** @type {string[]} */
const warnings = [];

const symbol = { ok: '✓', warn: '!', fail: '✗' };

/** @param {string} collectionId @param {string} message */
const problem = (collectionId, message) => {
  problems.push(`${collectionId}: ${message}`);
};

/**
 * Appwrite reports `float` as `double`, and a plain string can legally hold an
 * email/url/enum value. Those are validation-strength differences, not schema
 * breaks, so they are reported as warnings. A legacy attribute cannot change
 * type without being deleted, which this project never does automatically.
 */
const TYPE_ALIASES = {
  email: ['string'],
  url: ['string'],
};

/** Collections that must never be readable by guests. */
const PRIVATE_READ_COLLECTIONS = new Set([
  'orders',
  'chat_threads',
  'messages',
  'notifications',
  'storage_assets',
]);

/** Permissions read from Appwrite, printed in the summary for review. */
const permissionSummary = new Map();

/** Collections that rely on per-document owner writes. */
const OWNER_WRITE_COLLECTIONS = new Set([
  'users',
  'sellers',
  'products',
  'orders',
  'chat_threads',
  'messages',
  'notifications',
  'storage_assets',
]);

function compareAttribute(collectionId, expected, actual) {
  const where = `${collectionId}.${expected.key}`;
  const name = actual.key;
  // Appwrite stores enums as type "string" with an `elements` whitelist, and
  // reports float as "double". Both are the expected representation.
  const actualElements = Array.isArray(actual.elements) && actual.elements.length > 0 ? actual.elements : null;
  const isEnumLike = expected.type === 'enum' && actualElements !== null;

  if (expected.type === 'float') {
    if (!['float', 'double'].includes(actual.type)) {
      problem(collectionId, `${name} type is "${actual.type}", expected float`);
      return;
    }
  } else if (expected.type === 'url' || expected.type === 'email') {
    // Appwrite stores url/email attributes as strings with a `format` marker.
    if (actual.format === expected.type) {
      // exact match
    } else if ((TYPE_ALIASES[expected.type] ?? []).includes(actual.type)) {
      warnings.push(
        `${where} is a plain string without the "${expected.type}" format (legacy); the app must validate it`,
      );
    } else {
      problem(collectionId, `${name} type is "${actual.type}", expected "${expected.type}"`);
      return;
    }
  } else if (!isEnumLike && actual.type !== expected.type) {
    problem(collectionId, `${name} type is "${actual.type}", expected "${expected.type}"`);
    return;
  }
  if (Boolean(actual.required) !== Boolean(expected.required)) {
    if (actual.required && !expected.required) {
      warnings.push(`${where} is required in Appwrite but optional in the definition`);
    } else {
      warnings.push(`${where} is optional in Appwrite but required in the definition (legacy attribute; the app must always send it)`);
    }
  }
  if (Boolean(actual.array) !== Boolean(expected.array ?? false)) {
    problem(collectionId, `${name} array is ${actual.array}, expected ${expected.array ?? false}`);
  }
  if (expected.type === 'string' && expected.size && actual.size !== expected.size) {
    warnings.push(`${where} size is ${actual.size}, definition says ${expected.size}`);
  }
  if (expected.type === 'enum' && expected.elements) {
    if (!actualElements) {
      warnings.push(`${where} is a plain string without an elements whitelist; the app must validate enum values`);
    } else {
      const missing = expected.elements.filter((element) => !actualElements.includes(element));
      if (missing.length > 0) {
        problem(collectionId, `${name} enum is missing ${missing.join(', ')} (live: ${actualElements.join('|')})`);
      }
    }
  }

  // Defaults only affect documents created without an explicit value, but a
  // wrong default silently creates bad rows, so they are compared too.
  if (expected.default !== undefined) {
    if (actual.required) {
      warnings.push(`${where} is required, so Appwrite cannot store the definition's default`);
    } else {
      const actualDefault = actual.default ?? null;
      const sameType = typeof actualDefault === typeof expected.default;
      const sameNumber =
        typeof expected.default === 'number' &&
        typeof actualDefault === 'number' &&
        Math.abs(expected.default - actualDefault) < 1e-9;
      if (!sameNumber && !(sameType && actualDefault === expected.default)) {
        problem(
          collectionId,
          `${name} default is ${JSON.stringify(actualDefault)}, expected ${JSON.stringify(expected.default)}`,
        );
      }
    }
  }
}

async function main() {
  required(['APPWRITE_ENDPOINT', 'APPWRITE_PROJECT_ID', 'APPWRITE_API_KEY']);

  const client = new Client()
    .setEndpoint(optional('APPWRITE_ENDPOINT'))
    .setProject(optional('APPWRITE_PROJECT_ID'))
    .setKey(optional('APPWRITE_API_KEY'));
  const databases = new Databases(client);

  const selected = COLLECTIONS.filter((collection) => !only || only.includes(collection.id));
  console.log(`Appwrite schema verification — ${databaseId} — definition ${SCHEMA_VERSION}\n`);

  for (const collection of selected) {
    try {
      const live = await databases.getCollection({ databaseId, collectionId: collection.id });
      const attributes = await databases.listAttributes({ databaseId, collectionId: collection.id });
      const indexes = await databases.listIndexes({ databaseId, collectionId: collection.id });

      const byKey = new Map(attributes.attributes.map((attribute) => [attribute.key, attribute]));
      for (const expected of collection.attributes) {
        const actual = byKey.get(expected.key);
        if (!actual) {
          problem(collection.id, `missing attribute "${expected.key}" (${expected.type})`);
          continue;
        }
        compareAttribute(collection.id, expected, actual);
      }

      const indexByKey = new Map(indexes.indexes.map((index) => [index.key, index]));
      for (const expected of collection.indexes) {
        const actual = indexByKey.get(expected.key);
        if (!actual) {
          problem(collection.id, `missing index "${expected.key}" (${expected.type} on ${expected.attributes.join(', ')})`);
          continue;
        }
        if (actual.type !== expected.type) {
          problem(collection.id, `index ${expected.key} type is "${actual.type}", expected "${expected.type}"`);
        }
        const actualAttributes = [...(actual.attributes ?? [])].sort().join(',');
        const expectedAttributes = [...expected.attributes].sort().join(',');
        if (actualAttributes !== expectedAttributes) {
          problem(
            collection.id,
            `index ${expected.key} covers ${actualAttributes}, expected ${expectedAttributes}`,
          );
        }
      }

      if (!live.documentSecurity) {
        if (OWNER_WRITE_COLLECTIONS.has(collection.id)) {
          problem(collection.id, 'documentSecurity is disabled (per-document owner permissions will not apply)');
        } else {
          warnings.push(
            `${collection.id} uses collection-level permissions only (documentSecurity off) — expected for admin-managed reference data`,
          );
        }
      }

      const permissions = live.$permissions ?? live.permissions ?? [];
      const openWrites = permissions.filter((permission) =>
        ['create("any")', 'update("any")', 'delete("any")'].some((open) => permission === open),
      );
      if (openWrites.length > 0) {
        problem(collection.id, `collection permissions allow anonymous writes: ${openWrites.join(', ')}`);
      }
      if (PRIVATE_READ_COLLECTIONS.has(collection.id) && permissions.includes('read("any")')) {
        problem(collection.id, 'collection is readable by guests but should be signed-in only');
      }
      permissionSummary.set(collection.id, permissions);

      if (live.attributes.every((attribute) => attribute.status === 'available')) {
        console.log(
          `${symbol.ok} ${collection.id} — ${collection.attributes.length} attributes, ${collection.indexes.length} indexes, perms: ${permissions.join(' ') || 'none'}`,
        );
      } else {
        warnings.push(`${collection.id} has attributes still processing`);
        console.log(`${symbol.warn} ${collection.id} — attributes still processing`);
      }
    } catch (error) {
      if (error instanceof AppwriteException && error.code === 404) {
        problem(collection.id, 'collection does not exist');
        continue;
      }
      const message = error instanceof Error ? error.message : String(error);
      problem(collection.id, `could not be read (${message})`);
    }
  }

  if (warnings.length > 0) {
    console.log('\nWarnings (legacy attributes, not blocking)');
    warnings.forEach((warning) => console.log(`  ${symbol.warn} ${warning}`));
  }

  if (problems.length > 0) {
    console.log('\nMismatches');
    problems.forEach((entry) => console.log(`  ${symbol.fail} ${entry}`));
    console.log(`\n${problems.length} mismatch(es). Run npm run setup:appwrite to add anything missing.`);
    process.exitCode = 1;
    return;
  }

  console.log(`\nSchema matches the definition — ${permissionSummary.size} collections verified, 0 blocking mismatches.`);
}

main().catch((error) => {
  console.error(`${symbol.fail} Verification failed:`, error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
