# Appwrite database schema — Camiguin Online Market (Part 3)

**Schema version:** `2026-12-01.1`
**Database ID:** `APPWRITE_DATABASE_ID` from `.env` (default `camiguin-market`)
**Provisioner:** `scripts/setup-appwrite.mjs` · **Definition:** `scripts/appwrite-schema.mjs`

The Appwrite project settings in `.env` are reused as-is. No credentials are printed by the script and no `.env` value is copied into source code.

## How to run

```bash
npm run setup:appwrite:dry      # print the full plan, touches nothing
npm run setup:appwrite          # create database, collections, attributes, indexes, seed categories
npm run setup:appwrite:verify   # read-only: compare the live project with the definition
node scripts/setup-appwrite.mjs --only=products,orders
node scripts/setup-appwrite.mjs --skip-seed --wait-timeout=240
```

The script is **additive and idempotent**:

- collections, attributes, indexes and seed documents are skipped when they already exist;
- nothing is deleted, renamed or overwritten;
- attribute and index creation is asynchronous in Appwrite, so the script waits for `available` status before moving on;
- collection-level update/delete is never granted to `Role.users()` — owner writes come from per-document permissions the app sets on create.

Re-running after a partial failure is the intended recovery path.

## Collections

| Collection | Purpose | Read | Create | Update / delete |
|---|---|---|---|---|
| `users` | Profile document, ID = auth user ID | signed-in | signed-in users | document owner |
| `sellers` | Storefront + pickup pin, one per user | public | signed-in users | document owner |
| `categories` | Reference data (seeded) | public | admin team only | admin team only |
| `products` | Listings with Cloudinary/R2 media refs | public | signed-in sellers | owning seller |
| `orders` | One order per seller, line items as JSON | signed-in users | signed-in buyers | buyer + seller (status) |
| `chat_threads` | One product conversation per buyer | signed-in users | signed-in buyers | participants |
| `messages` | Thread messages (realtime in Part 9) | signed-in users | participants | sender |
| `notifications` | In-app inbox mirroring OneSignal | signed-in users | signed-in users | recipient |
| `storage_assets` | Cloudinary + R2 inventory for Part 13 | signed-in users | signed-in users | admin/server |

`documentSecurity: true` on every collection. Collection permissions are only the baseline (public read where marked, signed-in create where marked).

**Admin access** comes from `APP_ADMIN_TEAM_ID` when set (team role `APP_ADMIN_LABEL`, default `admin`); otherwise — as in this project, where the team ID is empty — from the `APP_ADMIN_LABEL` user label (`label:admin`). Every collection grants that admin role read, create, update and delete, so moderation does not need the server API key. Assign the label in Appwrite Console → Auth → user → **Labels**.

## Attributes at a glance

Only the decisions that matter later:

- `users.role` — enum `buyer | seller | admin`, default `buyer`.
- `sellers.user_id` — **unique**, links the storefront to the auth user. `pickup_lat` / `pickup_lng` are the OpenStreetMap pin for Part 10 (full pin picker UI), not a navigation system.
- `products.status` — enum `draft | pending | active | archived | rejected`, default `pending`; admin approval flips it to `active` in Part 12.
- `products.photos` — array of Cloudinary URLs; `products.r2_keys` — array of R2 object keys for originals/video. Both are arrays because Appwrite has no object attribute.
- `orders.items_json` / `orders.status_history_json` — JSON strings (16 KB cap each) because line items and status history are nested. Read them through a parser in the order service added in Parts 7–8.
- `orders.status` — mirrors `src/types.ts` `OrderStatus`: `pending_payment, paid, preparing, ready_for_pickup, shipped, completed, cancelled`.
- `chat_threads` has a **unique composite index** on `buyer_id + product_id`, which prevents duplicate conversations for the same product.
- `notifications.kind` — `order | chat | promo | system`, matching the Part 1 notification screen.
- `storage_assets.provider` — `cloudinary | r2`, unique on `provider + public_id`, with `status: active | orphaned | archived` so Part 13 can archive before deleting.

Full attribute sizes, defaults, min/max and descriptions live in `scripts/appwrite-schema.mjs` — that file is the source of truth, this document is the readable summary.

## Indexes

| Collection | Indexes |
|---|---|
| `users` | `email` (unique), `role`, `onesignal_id` |
| `sellers` | `user_id` (unique), `status`, `location` |
| `categories` | `slug` (unique), `is_active`, `sort_order` |
| `products` | `status`, `seller_id`, `category_id`, `price`, `$createdAt desc`, fulltext `title + description` |
| `orders` | `code` (unique), `buyer_id`, `seller_id`, `status`, `$createdAt desc` |
| `chat_threads` | `product_id`, `buyer_id`, `seller_id`, `buyer_id+product_id` (unique), `last_at desc` |
| `messages` | `thread_id+$createdAt`, `sender_id`, `read` |
| `notifications` | `user_id+$createdAt`, `read` |
| `storage_assets` | `provider`, `status`, `product_id`, `owner_id`, `provider+public_id` (unique) |

These indexes cover the queries Parts 4–13 need: active products by category, listings by seller, orders by buyer/seller, unread notifications, storage cleanup by status.

## Decisions (why it is shaped this way)

1. **String IDs instead of Appwrite relationships.** Every foreign key (`seller_id`, `category_id`, `buyer_id`, `thread_id`) is a plain string with an index. The UI already queries by these IDs, relationships would add cascade/delete semantics nobody asked for, and per-document permissions stay simple.
2. **Document security on, collection writes off.** A marketplace must never let one seller edit another's listing. The collection grants only public read and signed-in create; the app attaches `Permission.update(Role.user(ownerId))` when it writes a document. `buildDocumentPermissions()` in the schema file is the canonical template for that.
3. **Admin role, not an `admin` boolean on documents.** `APP_ADMIN_TEAM_ID` selects a team role; when it is empty the script falls back to the `APP_ADMIN_LABEL` user label, which is the mechanism the pre-existing `categories` collection already used. This keeps every collection editable by labelled admins without a `documents.read`-only API key. Part 12 still gates the admin *UI* on `users.role`; the database permission is the real enforcement.
4. **Pending by default.** New listings start as `pending`; only an approved listing is `active`. This is what the Part 1 admin screen already simulates.
5. **Seed only reference data.** The eight categories are seeded with the exact IDs the UI uses (`cat_food`, `cat_produce`, …). Sellers, products and orders stay out of the database until real accounts exist in Parts 4–8.

## Applied state (verified against the live project)

```text
✓ users          10 attributes, 3 indexes   read("users") create("users")
✓ sellers        14 attributes, 3 indexes   read("any") create("users")
✓ categories      7 attributes, 3 indexes   read("any") create/update/delete("label:admin")
✓ products       20 attributes, 6 indexes   read("any") create("users")
✓ orders         15 attributes, 5 indexes   read("users") create("users")
✓ chat_threads    8 attributes, 5 indexes   read("users") create("users")
✓ messages        5 attributes, 3 indexes   read("users") create("users")
✓ notifications   6 attributes, 2 indexes   read("users") create("users")
✓ storage_assets  9 attributes, 5 indexes   read("users") create("users")

9 collections · 94 attributes · 35 indexes · 0 blocking mismatches
```

Every collection additionally grants `read/create/update/delete("label:admin")` for moderation. `npm run setup:appwrite` converges existing collections additively (it adds missing grants, never removes one).

Trigger-safe permissions: no collection grants `create/update/delete("any")`, and orders, threads, messages, notifications and storage assets are not guest-readable. `users` is signed-in-only because public seller cards come from `sellers`; `categories` is guest-readable reference data.

### Live deviations (all non-blocking)

Appwrite represents enums as `string` + `elements`, URLs as `string` + `format: url`, and floats as `double`. Those are normal, and the verifier understands them. The only real deviations come from the earlier partial schema:

| Attribute | Live | Definition | Handling |
|---|---|---|---|
| `users.email` | plain string (no `email` format) | email | validate the address in app code (Part 4) |
| `users.role`, `products.condition`, `products.status` | optional | required | the app always sends a value; Part 14 adds input validation |
| `products.status` elements | `active, sold, pending, archived` | `draft, pending, active, archived, rejected` | **fixed in place**: `draft` and `rejected` were added; `sold` is kept for legacy rows |
| `products.status` default | `active` | `pending` | **fixed in place**: converged to `pending` (new listings wait for approval) |
| `products.condition` default | `used` | `new` | **fixed in place**: converged to `new` |
| `categories` | `documentSecurity` off | on | intentional: admin-managed reference data read through collection permissions |

Appwrite cannot change an attribute's type or required flag without recreating it, which would delete its data, so the verifier reports these as **warnings** and exits 0 when nothing blocking remains. Fresh projects created from this definition get the strict types.

### Defaults

`npm run setup:appwrite:verify` compares every attribute default as well as its type, elements and indexes, because a wrong default silently creates bad rows. The provisioner converges defaults with `update*Attribute` (`xdefault`), which changes only future documents — existing rows are never rewritten.

Required attributes cannot have a database default in Appwrite, so the definition only sets defaults on optional attributes. `products.status` (optional in the live project) defaults to `pending` and `products.condition` to `new`; required fields such as `orders.status` are always sent explicitly by the app.

### One manual step: document scopes for seeding

The API key in `.env` can manage collections, attributes and indexes but is missing `documents.read` / `documents.write`. Category seeding was therefore **blocked** (8 documents), and the rest of the schema is complete.

To finish seeding:

1. Appwrite Console → your project → **Overview → API keys** → open the key used by this project.
2. Add the scopes `documents.read` and `documents.write` (keep the existing `databases.*` scopes).
3. Run `npm run setup:appwrite` again — it seeds only the missing categories.

Without the seed, Parts 4–5 will read an empty `categories` collection until the documents are added (console, a Cloud Function, or a user session with admin role).

## Not in this part

- Auth sessions, user documents and role claims → Part 4.
- Product queries, search and category filtering against these collections → Part 5.
- Media uploads writing `products.photos` / `r2_keys` and `storage_assets` → Part 6.
- Chat realtime and message permissions → Part 9.
- Retention and cleanup jobs → Part 13.

## Rollback

Nothing is auto-deleted. To remove the schema, delete the collections in the Appwrite console (or via a separate, manual script) after exporting anything you need. The provisioner will not do it for you.
