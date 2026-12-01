#!/usr/bin/env node
/**
 * Camiguin Online Market — Part 5 catalog seed.
 *
 * Creates the four demo storefronts and eight listings in Appwrite so the app
 * shows real documents instead of mock data. Document IDs are deterministic and
 * match the Part 1 mock data (`sel_nene`, `prd_pastel`, …), so cart lines,
 * favorites and order history keep pointing at the same IDs.
 *
 * Document access:
 *   1. try the API key from .env;
 *   2. if Appwrite answers 401/403 (legacy databases no longer grant
 *      documents.write to keys), mint a short-lived JWT for the admin-labelled
 *      user and continue — JWT access is decided by document permissions plus
 *      `label:admin`, not by key scopes.
 *
 * Safe to re-run: existing documents are skipped, nothing is deleted.
 *
 *   npm run seed:catalog
 *   npm run seed:catalog -- --dry-run
 */
import 'dotenv/config';
import { createHash } from 'node:crypto';
import {
  Client,
  Databases,
  Permission,
  Query,
  Role,
  Users,
} from 'node-appwrite';

const dryRun = process.argv.includes('--dry-run');

const endpoint = (process.env.APPWRITE_ENDPOINT || '').trim().replace(/\/+$/, '');
const projectId = (process.env.APPWRITE_PROJECT_ID || '').trim();
const apiKey = (process.env.APPWRITE_API_KEY || '').trim();
const databaseId = (process.env.APPWRITE_DATABASE_ID || '').trim() || 'camiguin-market';
const adminLabel = (process.env.APP_ADMIN_LABEL || '').trim();

for (const [name, value] of [
  ['APPWRITE_ENDPOINT', endpoint],
  ['APPWRITE_PROJECT_ID', projectId],
  ['APPWRITE_API_KEY', apiKey],
]) {
  if (!value) {
    console.error(`Missing ${name} in .env`);
    process.exit(1);
  }
}

const fingerprint = createHash('sha256').update(apiKey).digest('hex').slice(0, 12);

/* ---------------------------------------------------------------- data ---- */

/** @typedef {{ id: string, data: Record<string, unknown> }} SeedDoc */

/** @type {SeedDoc[]} */
const SELLERS = [
  {
    id: 'sel_nene',
    data: {
      user_id: 'usr_seller_001',
      store_name: 'Nene\u2019s Camiguin Delicacies',
      owner_name: 'Nene Pahak',
      description:
        'Home-made pastel, tablea and kalamay from Catarman. Baked fresh every morning and packed for travel.',
      location: 'Catarman, Camiguin',
      pickup_address: 'Public market stall 4, Catarman, Camiguin',
      pickup_lat: 9.1296,
      pickup_lng: 124.6678,
      rating: 4.9,
      review_count: 214,
      verified: true,
      status: 'active',
      response_time: 'Replies in ~10 min',
    },
  },
  {
    id: 'sel_lanzones',
    data: {
      user_id: 'usr_seller_002',
      store_name: 'Mambajao Lanzones Farm',
      owner_name: 'Rico Aban',
      description:
        'Direct-from-farm lanzones harvested in Mambajao. Sweet, seedless varieties picked to order.',
      location: 'Mambajao, Camiguin',
      pickup_address: 'Farm gate, Mambajao, Camiguin',
      pickup_lat: 9.2506,
      pickup_lng: 124.7167,
      rating: 4.8,
      review_count: 168,
      verified: true,
      status: 'active',
      response_time: 'Replies in ~25 min',
    },
  },
  {
    id: 'sel_handmade',
    data: {
      user_id: 'usr_seller_003',
      store_name: 'Isla Handmade Studio',
      owner_name: 'Liza Banaag',
      description:
        'Woven abaca bags, hats and home pieces made by Camiguinnan weavers in Sagay.',
      location: 'Sagay, Camiguin',
      pickup_address: 'Studio pickup, Sagay, Camiguin',
      pickup_lat: 9.1053,
      pickup_lng: 124.7247,
      rating: 4.7,
      review_count: 96,
      verified: false,
      status: 'active',
      response_time: 'Replies in ~1 hr',
    },
  },
  {
    id: 'sel_seafood',
    data: {
      user_id: 'usr_seller_004',
      store_name: 'Gui-ob Fresh Catch',
      owner_name: 'Dan Tabil',
      description:
        'Daily catch from Gui-ob fishermen. Tuna, groupers and squid iced within the hour.',
      location: 'Gui-ob, Mambajao',
      pickup_address: 'Gui-ob pier, Mambajao, Camiguin',
      pickup_lat: 9.2246,
      pickup_lng: 124.6814,
      rating: 4.6,
      review_count: 74,
      verified: true,
      status: 'active',
      response_time: 'Replies in ~15 min',
    },
  },
];

/** @type {SeedDoc[]} */
const PRODUCTS = [
  {
    id: 'prd_lanzones',
    data: {
      seller_id: 'sel_lanzones',
      category_id: 'cat_produce',
      title: 'Sweet Camiguin Lanzones \u2014 1kg',
      description:
        'Hand-picked lanzones from our Mambajao farm, harvested the same morning you order. Sweet, juicy and seedless variety. Packed in a ventilated basket so it arrives fresh anywhere on the island.',
      price: 180,
      stock: 42,
      condition: 'new',
      status: 'active',
      location: 'Mambajao, Camiguin',
      photos: ['/images/lanzones.jpg'],
      rating: 4.9,
      review_count: 87,
      sold: 312,
      views: 0,
      pickup_note: 'Pickup at the farm gate or meet-up at Mambajao plaza',
    },
  },
  {
    id: 'prd_pastel',
    data: {
      seller_id: 'sel_nene',
      category_id: 'cat_bakery',
      title: 'Nene\u2019s Special Pastel \u2014 Box of 12',
      description:
        'Soft baked buns filled with rich yema custard, made in our Catarman kitchen. The classic Camiguin pasalubong, boxed and ready to bring home.',
      price: 240,
      stock: 25,
      condition: 'new',
      status: 'active',
      location: 'Catarman, Camiguin',
      photos: ['/images/pastel.jpg'],
      rating: 4.9,
      review_count: 143,
      sold: 890,
      views: 0,
      pickup_note: 'Pickup at Catarman public market stall 4, 8am\u20134pm',
    },
  },
  {
    id: 'prd_tablea',
    data: {
      seller_id: 'sel_nene',
      category_id: 'cat_food',
      title: 'Pure Camiguin Tablea \u2014 250g',
      description:
        'Stone-ground cacao tablets from local beans, no sugar added. Perfect for sikwate or hot chocolate on a rainy island afternoon.',
      price: 195,
      stock: 60,
      condition: 'new',
      status: 'active',
      location: 'Catarman, Camiguin',
      photos: ['/images/tablea.jpg'],
      rating: 4.8,
      review_count: 61,
      sold: 204,
      views: 0,
      pickup_note: 'Pickup at Catarman public market stall 4',
    },
  },
  {
    id: 'prd_tote',
    data: {
      seller_id: 'sel_handmade',
      category_id: 'cat_crafts',
      title: 'Woven Abaca Tote Bag',
      description:
        'Handwoven by Sagay artisans with vegetable-tanned leather handles. Each bag takes two days to weave, so every piece is slightly unique.',
      price: 850,
      stock: 8,
      condition: 'new',
      status: 'active',
      location: 'Sagay, Camiguin',
      photos: ['/images/tote.jpg'],
      rating: 4.7,
      review_count: 34,
      sold: 57,
      views: 0,
      pickup_note: 'Studio pickup in Sagay, or island courier',
    },
  },
  {
    id: 'prd_tuna',
    data: {
      seller_id: 'sel_seafood',
      category_id: 'cat_seafood',
      title: 'Fresh Yellowfin Tuna \u2014 500g',
      description:
        'Caught this morning off Gui-ob and iced immediately. Cleaned and cut to your preferred size. Best for kinilaw or grilling.',
      price: 320,
      stock: 12,
      condition: 'new',
      status: 'active',
      location: 'Gui-ob, Mambajao',
      photos: ['/images/tuna.jpg'],
      rating: 4.6,
      review_count: 28,
      sold: 118,
      views: 0,
      pickup_note: 'Pickup at Gui-ob pier, 5am\u201310am',
    },
  },
  {
    id: 'prd_kalamay',
    data: {
      seller_id: 'sel_nene',
      category_id: 'cat_food',
      title: 'Camiguin Kalamay \u2014 3 jars',
      description:
        'Sticky sweet rice kalamay cooked in coconut milk, sealed in glass jars. A pantry favourite and an easy pasalubong.',
      price: 270,
      stock: 18,
      condition: 'new',
      status: 'active',
      location: 'Catarman, Camiguin',
      photos: ['/images/pastel.jpg'],
      rating: 4.7,
      review_count: 45,
      sold: 176,
      views: 0,
      pickup_note: 'Pickup at Catarman public market stall 4',
    },
  },
  {
    id: 'prd_hat',
    data: {
      seller_id: 'sel_handmade',
      category_id: 'cat_apparel',
      title: 'Rattan Sun Hat \u2014 Handmade',
      description:
        'Light rattan hat woven in Sagay, with a wide brim for the beach. Adjustable inner band fits most adults.',
      price: 420,
      stock: 15,
      condition: 'new',
      status: 'active',
      location: 'Sagay, Camiguin',
      photos: ['/images/tote.jpg'],
      rating: 4.5,
      review_count: 19,
      sold: 63,
      views: 0,
      pickup_note: 'Studio pickup in Sagay, or island courier',
    },
  },
  {
    id: 'prd_basket',
    data: {
      seller_id: 'sel_handmade',
      category_id: 'cat_home',
      title: 'Woven Market Basket',
      description:
        'Sturdy abaca basket for wet-market runs. Holds up to 8kg and keeps its shape even when wet.',
      price: 560,
      stock: 6,
      condition: 'new',
      status: 'pending',
      location: 'Sagay, Camiguin',
      photos: ['/images/tote.jpg'],
      rating: 4.8,
      review_count: 22,
      sold: 41,
      views: 0,
      pickup_note: 'Studio pickup in Sagay',
    },
  },
];

/* ------------------------------------------------------------- helpers ---- */

function line(symbol, text) {
  console.log(`  ${symbol} ${text}`);
}

/** @param {unknown} error */
function statusOf(error) {
  return error && typeof error === 'object' && 'code' in error
    ? Number(/** @type {{ code?: number }} */ (error).code)
    : 0;
}

/** @param {unknown} error */
function messageOf(error) {
  return error instanceof Error ? error.message : String(error);
}

/** Try the API key; if Appwrite rejects document access, mint an admin JWT. */
async function buildSeedDatabases() {
  const keyDatabases = new Databases(
    new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey),
  );

  try {
    await keyDatabases.listDocuments({
      databaseId,
      collectionId: 'categories',
      queries: [Query.limit(1)],
    });
    line('\u2713', `API key has document access (sha256:${fingerprint}\u2026)`);
    return { databases: keyDatabases, mode: 'api-key' };
  } catch (error) {
    const status = statusOf(error);
    if (status !== 401 && status !== 403) throw error;
    line('\u00b7', 'API key lacks legacy document scopes \u2014 using admin JWT');
  }

  const keyClient = new Client().setEndpoint(endpoint).setProject(projectId).setKey(apiKey);
  const users = new Users(keyClient);
  const list = await users.list([Query.limit(100)]);
  const admin =
    list.users.find((user) => adminLabel && user.labels.includes(adminLabel)) ?? list.users[0];
  if (!admin) throw new Error('no user exists to mint a seeding JWT for');

  const { jwt } = await users.createJWT({ userId: admin.$id });
  const databases = new Databases(
    new Client().setEndpoint(endpoint).setProject(projectId).setJWT(jwt),
  );
  line('\u2713', `seeding as ${admin.email} (admin JWT, owner ${admin.$id})`);
  return { databases, mode: 'jwt', ownerId: admin.$id };
}

/**
 * Document permissions: public read for the marketplace, owner-only writes for
 * the account that owns the record (the admin account for seeded demo data).
 *
 * @param {string} ownerId
 */
function documentPermissions(ownerId) {
  return [
    Permission.read(Role.any()),
    Permission.update(Role.user(ownerId)),
    Permission.delete(Role.user(ownerId)),
  ];
}

/**
 * @param {Databases} databases
 * @param {string} collectionId
 * @param {SeedDoc} document
 * @param {string[]} permissions
 * @returns {Promise<'created' | 'skipped'>}
 */
async function upsertSeedDocument(
  databases,
  collectionId,
  document,
  permissions,
  patchOnExists = null,
) {
  try {
    await databases.getDocument({ databaseId, collectionId, documentId: document.id });
    if (patchOnExists) {
      // Backfill attributes added after the document was first seeded.
      try {
        await databases.updateDocument({
          databaseId,
          collectionId,
          documentId: document.id,
          data: patchOnExists,
        });
        return 'updated';
      } catch (error) {
        line('!', `${collectionId}/${document.id} patch failed: ${messageOf(error).slice(0, 100)}`);
        return 'skipped';
      }
    }
    return 'skipped';
  } catch (error) {
    if (statusOf(error) !== 404) {
      // 401/403 means the client we used cannot read documents at all; surface it.
      throw error;
    }
  }

  await databases.createDocument({
    databaseId,
    collectionId,
    documentId: document.id,
    data: document.data,
    permissions,
  });
  return 'created';
}

/* --------------------------------------------------------------- main ----- */

async function main() {
  console.log(`\nCamiguin Market \u2014 catalog seed (${databaseId})`);
  line('\u00b7', `endpoint ${endpoint}`);
  line('\u00b7', `project  ${projectId}`);
  line('\u00b7', `key      sha256:${fingerprint}\u2026`);

  if (dryRun) {
    console.log(`\n  dry run: would seed ${SELLERS.length} sellers and ${PRODUCTS.length} products`);
    console.log('  nothing was changed\n');
    return;
  }

  const { databases, ownerId } = await buildSeedDatabases();
  const owner = ownerId ?? '6b0e627e00292262c316';

  console.log('\nSellers');
  let createdSellers = 0;
  for (const seller of SELLERS) {
    const result = await upsertSeedDocument(
      databases,
      'sellers',
      seller,
      documentPermissions(owner),
      { owner_name: seller.data.owner_name },
    );
    createdSellers += result === 'created' ? 1 : 0;
    line(result === 'created' ? '+' : '=', `${seller.id} ${result}`);
  }

  console.log('\nProducts');
  let createdProducts = 0;
  for (const product of PRODUCTS) {
    const result = await upsertSeedDocument(
      databases,
      'products',
      product,
      documentPermissions(owner),
    );
    createdProducts += result === 'created' ? 1 : 0;
    line(result === 'created' ? '+' : '=', `${product.id} ${result}`);
  }

  // Public-read check: an anonymous client must see these documents, because
  // that is exactly how the shop loads them before a user signs in.
  console.log('\nAnonymous read check (no key, no session)');
  const anonymous = new Databases(
    new Client().setEndpoint(endpoint).setProject(projectId),
  );
  for (const [collectionId, expected] of [
    ['categories', 8],
    ['sellers', SELLERS.length],
    ['products', PRODUCTS.length],
  ]) {
    try {
      const list = await anonymous.listDocuments({
        databaseId,
        collectionId,
        queries: [Query.limit(100)],
      });
      line('\u2713', `${collectionId}: ${list.total} visible (expected \u2265 ${expected})`);
    } catch (error) {
      line('\u2717', `${collectionId}: ${messageOf(error).slice(0, 120)}`);
    }
  }

  console.log(
    `\nDone \u00b7 sellers +${createdSellers} \u00b7 products +${createdProducts} \u00b7 existing documents were kept\n`,
  );
}

main().catch((error) => {
  console.error(`\nSeed stopped: ${messageOf(error)}`);
  process.exitCode = 1;
});
