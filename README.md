# StockFlow: Order & Stock Management

StockFlow is an internal tool for a wholesale distributor. It has a **Django REST Framework** API and a **React + TypeScript** frontend. Staff use it to maintain the product catalogue, manage customers, raise sales orders, take orders through their lifecycle (draft → confirmed → shipped → delivered, or cancelled), and keep an auditable stock ledger.

The parts that matter most for correctness:

- **Stock never goes negative and is never oversold.** State changes run in one transaction with row-level locks taken in a fixed order. Threaded tests against PostgreSQL prove this.
- **Every important change is traceable.** The order history and the stock ledger are append-only and record who made each change and when.
- **Role rules live in one place.** A single capability matrix drives the API permission classes and also tells the UI which controls to show.

---


## Contents

1. [Tech stack](#tech-stack)
2. [Quick start](#quick-start)
3. [Sample logins](#sample-logins)
4. [Running the tests](#running-the-tests)
5. [Project layout](#project-layout)
6. [API overview](#api-overview)
7. [Concurrency and locking strategy](#concurrency-and-locking-strategy)
8. [Design decisions](#design-decisions)
9. [Frontend architecture](#frontend-architecture)
10. [Walkthrough notes](#walkthrough-notes)
11. [Scope: done, skipped, and known limitations](#scope-done-skipped-and-known-limitations)

---

## Tech stack

| Layer | Choice |
| --- | --- |
| API | Python 3.10+ (developed on 3.14; Docker and CI use 3.12), Django 5.2 LTS, Django REST Framework 3.16+, SimpleJWT, django-filter, drf-spectacular |
| Database | PostgreSQL 16 (recommended, used in Docker and CI) or SQLite (zero-config local default) |
| Frontend | React 19, TypeScript, React Router 7, TanStack Query 5, Tailwind CSS 4, Vite |
| Tests | pytest + pytest-django (backend); Vitest + Testing Library (frontend) |

## Quick start

### Option A: Docker (PostgreSQL, API and UI)

```bash
docker compose up --build
```

- UI: <http://localhost:5173>
- API: <http://localhost:8000/api/>, with Swagger UI at <http://localhost:8000/api/docs/>

The API container runs `migrate` on the empty database, loads the demo data (because the compose file sets `SEED_DEMO=true` and `DJANGO_DEBUG=true`) and serves the API with gunicorn. If a port is already in use, override it: `API_PORT=8002 WEB_PORT=5174 DB_PORT=55432 docker compose up --build`.

### Option B: local development

**Backend** (in `backend/`):

```bash
python -m venv .venv
# Windows: .venv\Scripts\activate    macOS/Linux: source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env              # turns on DEBUG for local development (Windows: copy)
python manage.py migrate
python manage.py seed_demo        # demo users, products, customers and orders
python manage.py runserver        # http://127.0.0.1:8000
```

The backend uses SQLite unless `DATABASE_URL` is set. To use PostgreSQL:

```bash
export DATABASE_URL=postgres://stock:stock@localhost:5432/stock
```

All settings are environment variables, and `backend/.env` is loaded automatically if it exists. See `backend/.env.example` for every option.

The defaults are for production. `DJANGO_DEBUG` is off unless you turn it on, and with it off the app refuses to start without a real `DJANGO_SECRET_KEY`, and HTTPS redirects, HSTS and secure cookies are on. `seed_demo` refuses to run with debug off.

**Frontend** (in `frontend/`):

```bash
npm install
npm run dev                       # http://localhost:5173
```

The Vite dev server proxies `/api` to `http://127.0.0.1:8000`. To change that, copy `frontend/.env.example` to `frontend/.env` and edit it. For example, `VITE_PROXY_TARGET=http://127.0.0.1:8001` if the API runs on another port. `.env` is git-ignored.

## Sample logins

`python manage.py seed_demo` creates the following users. The password for all of them is **`Passw0rd!`**.

| Username | Role | Notes |
| --- | --- | --- |
| `admin` | Admin | Also a Django superuser (`/admin/`) |
| `sales` | Sales User | Owns several of the sample orders |
| `sales2` | Sales User | Use it to check that sales users only see their own orders |
| `inventory` | Inventory Manager | Adjusts stock and ships orders |

The seed data includes orders in every lifecycle state. The draft for **Brightline Electrical** requests more cable than is in stock, so confirming it demonstrates the `insufficient_stock` error. The login page has one-click buttons for the demo accounts (dev builds only).

## Running the tests

**Backend**: one command, run in `backend/`:

```bash
pytest
```

There are 155 tests. They run on SQLite by default. To run them on PostgreSQL, which is what the concurrency tests are designed for:

```bash
docker run -d --name pg -e POSTGRES_DB=stock -e POSTGRES_USER=stock -e POSTGRES_PASSWORD=stock -p 5432:5432 postgres:16-alpine
DATABASE_URL=postgres://stock:stock@localhost:5432/stock pytest
```

| File | Covers |
| --- | --- |
| `test_products.py` | Case-insensitive SKU uniqueness (API and DB constraint), invalid price, negative or fractional stock, whitespace trimming, search and filters, deterministic pagination, the N+1 guard |
| `test_orders.py` | Nested create, price snapshot, client totals ignored, invalid items and customers, inactive customer or product, draft editing, frozen non-draft orders, own-orders scoping, combined filters |
| `test_lifecycle.py` | Stock deducted exactly once (with a repeated request), insufficient stock names every short product and changes nothing, cancel restores stock exactly once, **parametrised test over every invalid transition**, audit rows only for real changes |
| `test_stock_adjustments.py` | Signed adjustments, negative-result rejection, mandatory reason, ledger contents |
| `test_permissions.py` | Role × action matrix for confirm, ship, deliver, cancel, adjust-stock and product management; 401 vs 403; JWT login and `/me` |
| `test_concurrency.py` | `TransactionTestCase` with real threads: two orders racing for the last units, the same order confirmed twice at once, opposite lock order without deadlock, adjustments racing a confirmation |
| `test_customers_and_errors.py` | Customer rules and the consistent error shape, including that unhandled errors do not leak internals |

**Frontend**: run in `frontend/`:

```bash
npm test            # 28 Vitest tests
npm run typecheck
npm run lint
```

The frontend tests cover exact money arithmetic, the order-builder reducer and validation, lifecycle button states per role, optimistic status updates with rollback, the stock-shortage error toast, an order-builder integration test (live totals, validation, request payload), login, and API error normalisation.

**CI**: `.github/workflows/ci.yml` runs both suites on every push. The backend job runs against a PostgreSQL service container and checks that no migrations are missing.

## Project layout

```
backend/
  config/            settings (env-driven), urls
  apps/
    common/          error handler, pagination, stable ordering, append-only base model, seed_demo command
    accounts/        roles.py (capability matrix), permissions.py, /auth endpoints, role-group migration
    catalog/         Product, StockAdjustment, stock services
    customers/       Customer
    orders/          Order, OrderItem, OrderHistory, state machine, services (transactions and locking)
  tests/
frontend/src/
  api/               axios client (JWT refresh, error normalisation), typed endpoints, query keys
  auth/              AuthProvider, useAuth, route guards
  components/        layout, toasts, error details, badges, UI primitives
  features/          products, customers, orders, stock, dashboard (pages, hooks, pure logic)
  lib/               money (integer-cent arithmetic), formatting, URL-synced list params
docs/openapi.yaml    generated OpenAPI 3 schema
```

## API overview

Every endpoint requires a JWT (`Authorization: Bearer <access>`). The live schema is at `/api/schema/` and Swagger UI is at `/api/docs/`. A static copy is in `docs/openapi.yaml`.

| Endpoint | Purpose |
| --- | --- |
| `POST /api/auth/token/`, `POST /api/auth/token/refresh/` | Obtain or refresh JWTs. Login is limited to 10 attempts per minute per IP and refresh to 30 (HTTP 429 after that). Each refresh returns a new refresh token and blacklists the old one. |
| `POST /api/auth/logout/` | Blacklist a refresh token (the UI calls this on sign-out) |
| `GET /api/auth/me/` | Current user, role and capability list |
| `GET /api/dashboard/` | Dashboard figures, scoped to the user: KPIs, orders by status, 7-day activity, recent orders, low stock |
| `GET, POST /api/products/` and `GET, PUT, PATCH /api/products/{id}/` | List, create, retrieve and update products (there is no DELETE) |
| `POST /api/products/{id}/deactivate/` and `/activate/` | Change active state |
| `POST /api/products/{id}/adjust-stock/` | `{"change_quantity": -3, "reason": "Damaged"}` |
| `GET /api/products/categories/`, `GET /api/products/low-stock/` | Filter helper; low-stock report (bonus item) |
| `GET /api/stock-adjustments/` | Read-only stock ledger |
| `GET, POST /api/customers/` and `GET, PUT, PATCH /api/customers/{id}/` | Customer CRUD (deactivate with `is_active`; there is no DELETE) |
| `GET, POST /api/orders/` and `GET, PUT, PATCH /api/orders/{id}/` | List, create (nested items), retrieve, update a draft |
| `POST /api/orders/{id}/confirm/`, `ship/`, `deliver/`, `cancel/` | Lifecycle actions |
| `GET /api/orders/{id}/history/` | Read-only audit trail |

**Search, filtering and ordering.** All filters combine in one request.

- Products: `?search=` (name or SKU, partial, case-insensitive), `is_active`, `category`, `low_stock`, `ordering`.
- Orders: `?search=` (order number, customer name or email), `status` (repeatable), `customer`, `product`, `date_from`, `date_to`, `ordering`.
- Customers: `?search=`, `is_active`.

**Pagination.** Every list uses `?page=` and `?page_size=` (maximum 100). The default ordering is newest first. A custom `StableOrderingFilter` always appends `-id` as a tie-breaker, so pages never repeat or skip rows, even when many rows share a timestamp. A test covers this.

**Errors.** A custom DRF exception handler gives every error the same shape:

```json
{ "code": "insufficient_stock",
  "message": "Not enough stock to confirm the order: AB-100 (requested 15, available 10).",
  "details": [ { "product": "AB-100", "product_id": 5, "name": "Hex Bolt", "requested": 15, "available": 10 } ] }
```

| Status | When | Example codes |
| --- | --- | --- |
| 400 | Validation or unusable input | `validation_error`, `inactive_customer`, `inactive_product`, `negative_stock` |
| 401 | Missing or invalid token | `not_authenticated`, `token_not_valid` |
| 403 | Role lacks the capability | `permission_denied` |
| 404 | Not found, or outside the user's scope | `not_found` |
| 409 | Business-rule conflict | `insufficient_stock`, `invalid_status_transition`, `order_not_editable`, `conflict` |

Unexpected exceptions are logged and returned as a generic 500 `server_error`. Stack traces and exception text are never sent to the client.

**Idempotency.** Repeating an action that has already taken effect, such as confirming a confirmed order, returns **200** with the current order. It changes nothing, deducts no stock and writes no history. The response carries `X-Idempotent-Replay: true` so clients can tell a replay from a real change.

## Concurrency and locking strategy

**Approach: pessimistic row locks (`SELECT … FOR UPDATE`) inside `transaction.atomic()`, taken in a fixed order.** Every state-changing operation (confirm, cancel, ship, deliver, draft edit, stock adjustment) lives in a service function in `apps/*/services.py` and follows the same protocol:

1. **Lock the order row, then read its status.** A second request for the same order blocks on this lock. When it continues, it sees the committed new status, so it either becomes an idempotent no-op or is rejected as an invalid transition. Two simultaneous confirmations therefore cannot both deduct stock.
2. **Lock the product rows in ascending primary-key order.** Two orders that share products always acquire locks in the same sequence, so they queue rather than deadlock. `test_many_orders_sharing_products_in_opposite_order_do_not_deadlock` checks this.
3. **Validate against the locked quantities, write the changes, append history, commit.** Any exception rolls back everything. A failed confirmation leaves no partial deductions, no status change and no audit row.

Stock adjustments lock the single product row the same way. The database also has a final safety net: `stock_quantity` is a `PositiveIntegerField` (a `CHECK >= 0` constraint), SKU and email have functional unique indexes on `LOWER(...)`, and `(order, product)` is unique.

**Why this approach.** Confirmation has to check *several* products and then deduct them all or none. Row locks make the check and the write atomic for the whole set, and the error can list every short product with its real available quantity. A conditional `UPDATE … SET stock = stock - n WHERE stock >= n` is lock-free and very fast for one row. For a multi-line order, though, it needs per-row rollback bookkeeping and cannot report all shortages cleanly. Optimistic version columns would turn contention into retries; under a "last units" rush that means many failed attempts.

**Trade-offs.**

- Confirmations that touch the same product are serialised, so a very popular SKU becomes a hot row. Locks are held only for a few short queries, which is fine at this scale. At much higher scale I would consider sharding stock into reservation buckets or a queue.
- The locks need a database with row-level locking. **PostgreSQL** (and MySQL/InnoDB) gives real row locks. **SQLite** ignores `select_for_update`. To stay correct on SQLite, the settings switch transactions to `BEGIN IMMEDIATE` (Django 5.1+ `transaction_mode`), which takes the database-wide write lock at the start of each transaction. That is correct but serialises *all* writers, so SQLite is for local development only. The concurrency tests pass on both databases.
- Isolation is the default READ COMMITTED. That is enough because every read that a decision depends on happens *after* the relevant row lock is taken.

## Design decisions

- **Service layer.** Views stay thin: they authenticate, scope, deserialise and call a service. All business rules (transitions, stock, audit) live in `services.py`. The same code paths serve the API, the seed command and the tests.
- **Capability matrix instead of scattered role checks.** `apps/accounts/roles.py` maps capabilities (`order.confirm`, `stock.adjust`, …) to roles exactly as the brief's table does. Each viewset declares `action_capabilities = {"confirm": Cap.ORDER_CONFIRM, …}`, and one reusable `ActionCapability` permission class enforces them. An action missing from the map is denied by default. Row-level rules ("own orders", "active products only") are `scope_*` queryset helpers in the same module. Out-of-scope objects return **404** rather than 403, so their existence is not leaked. `/api/auth/me/` returns the capability list, and the UI uses it for navigation and buttons.
- **Roles are Django groups** (`Admin`, `Sales User`, `Inventory Manager`), created by a data migration so `migrate` alone gives a working system. Superusers count as Admin.
- **Order numbers** have the form `ORD-<year>-<pk:06d>`. The number is assigned in the same transaction right after insert, so it is unique and needs no counter table or extra lock.
- **Price snapshots.** Each `OrderItem` copies `unit_price` when it is added. When a draft is edited, lines that stay keep their original snapshot and only newly added products take the current price. Totals (`line_total` and `total_amount`) are computed on the server only. The write serializer accepts just `customer` and `items[].product/quantity`, so client-sent totals, prices, status, order number or `created_by` are ignored.
- **Inactive products.** They cannot be added to new or draft orders. Confirmation also rejects an order whose product was deactivated after it was drafted, so a deactivated item is never sold.
- **Stock moves only through ledger-recorded paths.** Opening stock at product creation is written as an adjustment ("Opening stock"). After creation, `stock_quantity` cannot be edited directly; the API points the user to `adjust-stock`. `StockAdjustment` and `OrderHistory` are append-only: instance save/delete and queryset update/delete raise errors, and the admin is read-only.
- **Audit.** History records `created`, `confirmed`, `shipped`, `delivered` and `cancelled`, as the brief requires. It also records `updated` for real draft edits, noting which parts changed. Edits that change nothing, repeated actions and rejected requests write nothing.
- **Money** uses `DecimalField` everywhere and is serialised as strings. The frontend calculates in integer cents, so its live totals exactly match the server's Decimal results.
- **N+1 avoidance.** Order lists use `select_related(customer, created_by)` and `annotate(Count(items))`. The detail view adds `prefetch_related(items__product)`. The product filter on orders uses `EXISTS`, which avoids duplicate rows. Tests use `django_assert_max_num_queries` to keep query counts constant as data grows.

## Frontend architecture

- **Server state lives in TanStack Query.** Query keys are centralised (`api/endpoints.ts → qk`), so invalidation is consistent: confirming or cancelling an order also invalidates product lists, because stock changed. Lists use `keepPreviousData`, so tables stay visible while paging.
- **Auth.** JWT access and refresh tokens are stored in `localStorage`. An axios interceptor attaches the token. On a 401 it performs a **single shared refresh** that concurrent requests wait on, then retries the request. If the refresh fails, it clears the session and the app redirects to login. `AuthProvider` loads `/me` once and exposes `can(capability)`.
- **Role-based UI.** Navigation items, page routes (`RequireCapability`), action buttons and filters all come from `can(...)`. Lifecycle buttons combine role (hidden if the role can never perform the action) with `allowed_transitions` from the API (disabled, with a tooltip reason, if the current status forbids it). The pure logic is in `features/orders/lifecycle.ts` and is unit-tested.
- **Optimistic updates.** Lifecycle transitions and product activate/deactivate update the cache immediately and roll back on error.
- **Errors.** Every failure is normalised to an `ApiError {status, code, message, details}`. Toasts render structured details: `insufficient_stock` shows a table of product, requested, available and shortfall; validation errors list each field. Forms show field errors inline from both client-side validation (which mirrors the API rules) and the server's response.
- **Reusable UI kit** (`components/ui/`). `DataTable` is a column-config table with sortable headers, loading, refresh and empty states, row actions, and numbered pagination with a rows-per-page selector. `FilterPanel` is a standalone filter card: you edit a draft and apply it with Filter, and Clear resets it. Also included: `Panel` (a card with a branded header bar), gradient `Button` variants, `IconAction` row buttons, `Loader`, `Modal` and form fields. List pages are mostly configuration: fields, columns and a query hook.
- **Loading.** One `Loader` component (three "stock crates" in the brand gradient) covers every case. Lazy-loaded pages show it inside the shell. First loads show it in the table. Refreshes show it as an overlay. The session check shows it full-screen. A gradient progress bar under the top bar is shown whenever any API request or mutation is in flight.
- **Shareable list state.** Filters, search and page number are kept in the URL query string, so a filtered list survives a reload and can be shared.
- **Responsive.** There is a sidebar on desktop and a collapsible menu on mobile. Low-priority table columns hide on small screens.

## Walkthrough notes

**What happens if the server crashes mid-confirmation?** Confirmation is a single database transaction. If the process dies before `COMMIT`, PostgreSQL rolls the whole transaction back and releases its locks: no stock is deducted, the status stays DRAFT and no history row exists. If the crash happens after `COMMIT` but before the HTTP response is sent, the client sees a network error and retries. The retry is safe, because confirming an already-confirmed order returns 200 with no side effects.

**How would you extend this for partial shipments?** I would add a `Shipment` model with `ShipmentLine` rows (each with `order_item` and `quantity`), plus a `quantity_shipped` field on `OrderItem`, kept consistent under the same order-row lock. I would add a `PARTIALLY_SHIPPED` status, with `CONFIRMED → PARTIALLY_SHIPPED → SHIPPED` and `PARTIALLY_SHIPPED → PARTIALLY_SHIPPED`. Cancellation would then return only the unshipped remainder to stock. Stock is already deducted at confirmation, so shipments would not move stock. Each shipment would write an `OrderHistory` row, with the shipment id in the note or in a new foreign key.

**Why not a conditional atomic update?** See [Concurrency and locking strategy](#concurrency-and-locking-strategy). It is a good fit for single-row decrements, and I would use it for a high-volume "reserve one unit" endpoint.

## Scope: done, skipped, and known limitations

Everything in sections 3–10 of the brief is implemented. Of the optional bonus items:

| Bonus | Status |
| --- | --- |
| Dockerfile and docker-compose (API + PostgreSQL, plus the UI) | Done |
| Low-stock report | Done (`/api/products/low-stock/`, dashboard card, product filter) |
| CI with GitHub Actions | Done (backend on PostgreSQL; frontend lint, typecheck, test, build) |
| `Idempotency-Key` header on confirm | **Skipped.** Confirm is already naturally idempotent, and `X-Idempotent-Replay` tells callers when a request was a replay. A full implementation would store `(user, key) → response` in a table, written in the same transaction as the confirmation. |

Known limitations, deliberately left as they are for the scope of an assessment:

- Tokens are kept in `localStorage`, which is simple but readable by injected scripts. Refresh tokens rotate and are blacklisted on use and on logout, which limits the damage, but an access token stays valid until it expires (15 minutes).
- Rate-limit counters use Django's default in-process cache, so each gunicorn worker counts separately. A multi-server deployment should point `CACHES` at Redis. Behind a reverse proxy, set `DJANGO_NUM_PROXIES` so limits apply to the real client IP.
- Blacklisted and expired tokens accumulate in the database. Run `python manage.py flushexpiredtokens` on a schedule (for example, daily).
- Demo passwords are fixed and documented. The seed command only runs with debug on, or with `--allow-production`.
- The Docker image serves the API with gunicorn, runs as a non-root user and serves admin static files with WhiteNoise. It does not serve the built frontend, which should go behind a reverse proxy or CDN.
- Order dates use the server time zone (`TIME_ZONE`, UTC by default).
