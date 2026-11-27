# AquaLink

**Integrated Water Refilling Station Management and Delivery Tracking System**

AquaLink is a full-stack, database-backed ordering and delivery platform for a water refilling station. It provides three separate portals (Customer, Rider, Owner) on top of one Supabase PostgreSQL database, with server-side role enforcement, atomic order transactions, and COD tracking. This is a working implementation, not a static prototype.

---

## 1. Project overview

Customers browse products, place rush or scheduled orders, pay cash on delivery (COD), follow their order on a visual tracker, and submit ratings, suggestions, or complaints. Owners manage products, inventory, orders, rider assignments, sales, expenses, customers, reports, and feedback from a live dashboard. Riders see only their assigned deliveries, update delivery status, record COD, and review their history.

All business data lives in PostgreSQL. The browser never reads or writes a local JSON file as the source of truth, never receives the service-role key, and never decides its own role.

**Core workflow:**

```
Customer order (order_received)
  → Owner approves (preparing, stock deducted once, sale created as unpaid)
  → Owner assigns rider (assigned)
  → Rider marks out_for_delivery
  → Rider marks delivered (sale sold_at set)
  → Rider records COD (sale marked paid, order cod_status = paid)
```

Scheduled orders additionally create a `reservations` row that the owner approves, reschedules, or rejects.

---

## 2. Features by role

### Customer
- Register/login; profile and password management.
- Browse catalog with live prices and availability.
- Cart with rush or scheduled delivery, delivery address, and instructions.
- Order history with filters and a visual tracking timeline.
- COD payment status visible on each order.
- Ratings, suggestions, and complaints, with complaint resolutions from the owner.

### Rider
- Dedicated login; can only see deliveries assigned to them.
- Assigned-delivery list with customer address, items, priority, and notes.
- Status updates limited to `assigned → out_for_delivery → delivered` for their own deliveries.
- COD collection with amount validation and duplicate prevention.
- Delivery history and status timeline.

### Owner
- Live dashboard: sales, orders, pending orders, active/completed deliveries, customers, riders, stock alerts, expenses, and net income; charts and refresh control.
- Order review: approve, reject, cancel, review reservations, assign riders.
- Products, inventory ledger, restock, and low-stock alerts.
- Sales, COD status, and CSV exports.
- Customer and rider management (create/deactivate riders).
- Expenses and business settings.
- Reports, feedback/complaint resolution, and notifications.

---

## 3. Architecture and folder structure

```
AquaLink/
├── api/index.js                 # Vercel serverless entry (exports the Express app)
├── server.js                    # Local Express entry (also imported by Vercel)
├── config/env.js                # Environment configuration
├── server/
│   ├── routes/                  # Endpoint definitions and role middleware
│   ├── controllers/             # Request handling and validation-oriented logic
│   ├── services/                # Auth, database clients, order/business services
│   ├── middleware/              # Auth, validation, error handling
│   └── utils/                   # Constants, responses, CSV
├── public/
│   ├── index.html               # Role selection portal
│   ├── customer/  rider/  owner/    # HTML pages
│   ├── js/shared/               # API client, UI helpers, app bootstrap
│   ├── js/{customer,rider,owner}/  # Generated page scripts
│   └── css/                     # Global and per-role styles
├── supabase/
│   ├── schema.sql               # Tables, enums, constraints, indexes, triggers
│   ├── migrations/
│   │   ├── 001_row_level_security.sql
│   │   ├── 002_transaction_functions.sql
│   │   ├── 003_reporting_views.sql
│   │   └── 004_grants.sql
│   ├── seed.sql                 # Optional sample products and settings
│   └── tests/
│       ├── local-auth-shim.sql  # Local-only stand-in for Supabase auth objects
│       ├── rpc-integration.sql  # SQL end-to-end transaction assertions
│       └── rls-integration.sql  # SQL row-level security isolation assertions
├── scripts/
│   ├── page-defs/               # Source of truth for generated page scripts
│   ├── generate-pages.js        # Regenerates public HTML/JS from page-defs
│   └── seed-dev-accounts.js     # Creates placeholder dev users via Auth Admin API
├── tests/                       # Node unit + HTTP smoke tests
├── .env.example
├── vercel.json
└── package.json
```

> **Editing frontend pages:** files in `public/js/{customer,rider,owner}/` and the role HTML pages are generated. Change `scripts/page-defs/*.js`, then run `npm run generate:pages`. Shared files in `public/js/shared/` and `public/css/` are hand-written.

---

## 4. Technology stack

| Layer | Technology |
| --- | --- |
| Frontend | Semantic HTML, CSS (no framework), vanilla JavaScript |
| Backend | Node.js 20+, Express 4 |
| Database | Supabase PostgreSQL (with Row Level Security) |
| Auth | Supabase Auth, server-side token verification, httpOnly cookies |
| Security | Helmet, express-rate-limit, express-validator, role middleware |
| Deployment | Vercel (`@vercel/node` + static files) |
| Tests | Node's built-in test runner; SQL assertions via `psql` |

There are no external CDNs or chart libraries; charts are rendered with lightweight CSS bars.

---

## 5. Prerequisites

- Node.js **20 or newer** and npm.
- A Supabase project (free tier is sufficient).
- Git (optional, for version control).
- Docker (optional, only for running the SQL integration tests locally without Supabase).

---

## 6. Local setup

### 6.1 Install dependencies

```bash
cd AquaLink
npm install
```

### 6.2 Create the database schema

In the Supabase SQL Editor, run these files **in this exact order**:

1. `supabase/schema.sql`
2. `supabase/migrations/001_row_level_security.sql`
3. `supabase/migrations/002_transaction_functions.sql`
4. `supabase/migrations/003_reporting_views.sql`
5. `supabase/migrations/004_grants.sql` (required if tables were created before this script existed; safe to rerun)
6. `supabase/seed.sql` (optional; sample products, settings, and starting stock)

Do **not** run `supabase/tests/local-auth-shim.sql` in Supabase — it is only for local Docker testing.

### 6.3 Configure environment variables

```bash
copy .env.example .env
```

Fill in from **Supabase → Project Settings → API**:

| Variable | Purpose |
| --- | --- |
| `SUPABASE_URL` | Project URL |
| `SUPABASE_ANON_KEY` | Publishable/anon key; used server-side to verify user tokens |
| `SUPABASE_SERVICE_ROLE_KEY` | **Server-only** admin key for business operations |
| `PORT` | Local port (default `3000`) |
| `OWNER_EMAILS` | Comma-separated emails allowed to use owner sign-up; clear after bootstrap |
| `OWNER_BOOTSTRAP_CODE` | Server-side code required by `/owner/register.html`; clear after first owner |
| `NODE_ENV` | `development` locally, `production` on Vercel |
| `COOKIE_SECURE` | `true` on HTTPS deployments (automatic in production) |

`.env` is git-ignored. Never put the service-role key in frontend code, logs, or client-side configuration.

### 6.4 Create development accounts

Option A — use the **owner sign-up page** at http://localhost:3000/owner/register.html (linked from the owner login). It only works while **no owner exists yet**, and requires either the email listed in `OWNER_EMAILS` or the `OWNER_BOOTSTRAP_CODE` from `.env`. After it succeeds, clear both values from `.env` and restart the server.

Option B — register a customer through `/customer/register.html`, then promote the owner via `OWNER_EMAILS` and log in once.

Option C — create all three placeholder accounts at once:

```bash
npm run seed:accounts
```

Or paste `supabase/dev-accounts.sql` into the Supabase SQL Editor (after applying the schema and migrations). It creates the same three accounts with bcrypt passwords and the matching `customers`/`riders` rows. This is a development shortcut; the Auth Admin API is the recommended production path.

Default development credentials (override with the `DEV_*` variables in `scripts/seed-dev-accounts.js`):

| Role | Email | Password |
| --- | --- | --- |
| Owner | `owner@aqualink.local` | `ChangeMe123!` |
| Rider | `rider@aqualink.local` | `ChangeMe123!` |
| Customer | `customer@aqualink.local` | `ChangeMe123!` |

**Change these passwords before any real deployment.** Create additional riders from **Owner → Riders**.

### 6.5 Run the app

```bash
npm start          # http://localhost:3000
npm run dev        # auto-restarts on server file changes
```

Open the role selector at `http://localhost:3000/`. If Supabase variables are missing, pages still load but API calls return `503`.

---

## 7. Database design

- All primary keys are UUIDs; all business tables use foreign keys with restrictive/cascade behavior where appropriate.
- Enums: `user_role`, `order_status`, `delivery_type`, `reservation_status`, `payment_status`, `movement_type`, `feedback_type`, `feedback_status`.
- Tables: `profiles`, `customers`, `riders`, `products`, `inventory`, `inventory_movements`, `orders`, `order_items`, `deliveries`, `delivery_status_history`, `reservations`, `cod_collections`, `sales`, `customer_feedback`, `complaint_resolutions`, `expenses`, `notifications`, `business_settings`.
- Indexes cover order status/date, rider assignment, COD collection, sales, feedback, notifications, and inventory movements.
- `updated_at` triggers run on all mutable tables; inventory changes sync the cached `products.stock_quantity`.

**Identity invariant:** `customers.id` and `riders.id` are the same UUID as the corresponding `profiles.id` (the Supabase Auth user ID). Both columns also have a `user_id` foreign key to `profiles`. The API relies on this invariant: `req.user.id` is used directly as `customer_id` or `rider_id`. All account-creation paths insert the role row with an explicit `id`.

**Atomic RPC functions** (`supabase/migrations/002_transaction_functions.sql`) run as `SECURITY DEFINER` in one database transaction:

| Function | Guarantees |
| --- | --- |
| `rpc_create_order` | Prices come from the DB, duplicate cart items are merged, stock is checked, delivery/reservation records created |
| `rpc_approve_order` | Owner only; deducts stock once via `stock_deducted` and ledger movement; creates unpaid sale |
| `rpc_reject_order` / `rpc_cancel_order` | Owner only; release deducted stock once, remove sale, write history |
| `rpc_assign_rider` | Owner only; active rider required; notifies rider and customer |
| `rpc_update_delivery` | Only the assigned rider; strict status sequence; updates order and sale timestamps |
| `rpc_record_cod` | Only the assigned rider; amount must match total; unique order constraint blocks duplicates; sale becomes paid |

Row Level Security is enabled on every business table (`001_row_level_security.sql`). Customers can read only their own orders/feedback, riders only assigned deliveries, and owners everything. The Node API uses the service role with its own server-side authorization; RLS is a second layer for any direct Supabase client access. `003_reporting_views.sql` adds reporting views used by the owner reports.

---

## 8. Security and authorization

- **Roles come only from `profiles`.** The browser cannot send a role claim; every privileged route passes through `requireAuth` and role middleware (`customer`, `rider`, `owner`).
- Session access/refresh tokens are stored in **httpOnly, SameSite cookies** set by the server; the frontend calls `/api/auth/me` to learn the current user.
- Supabase tokens are verified server-side with `auth.getUser()`; roles are re-read from the database on every request.
- The service-role key exists only in server environment variables.
- Input is validated with `express-validator` (UUIDs, amounts, dates, ratings, required fields); Helmet adds baseline HTTP headers; `/api` is rate-limited.
- Owners alone can approve/assign/cancel, manage inventory and settings, and read reports.
- Riders can update status and COD **only** for deliveries assigned to them; the database RPC re-checks this independently of the controller.
- Stock is deducted only on approval and released only once on rejection/cancellation; COD is idempotent via a unique `order_id` constraint plus an explicit pre-check.
- Prices are always read from `products`; client-supplied prices are ignored.
- Owner self-registration is guarded server-side: it requires `OWNER_EMAILS` or `OWNER_BOOTSTRAP_CODE`, and only works while no active owner exists. Clear both values after the first owner is created.

---

## 9. API reference

All routes are prefixed with `/api`. Successful responses are `{ "success": true, "data": ... }`; failures are `{ "success": false, "error": { "message": "..." } }`.

| Group | Endpoints | Access |
| --- | --- | --- |
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/logout`, `GET /auth/me`, `GET/PATCH /auth/profile`, `PATCH /auth/password` | public for register/login, otherwise authenticated |
| Orders | `GET /orders/mine`, `POST /orders`, `GET /orders/track/:reference`, `GET /orders/:id` | customer / authenticated |
| Orders (owner) | `GET /orders`, `POST /orders/:id/approve`, `/reject`, `/cancel`, `POST /orders/:id/reservation/review` | owner |
| Orders (rider) | `POST /orders/cod`, `POST /orders/status` | rider / authenticated |
| Deliveries | `GET /deliveries/mine`, `GET /deliveries/history`, `GET /deliveries/:id`, `GET /deliveries/:id/timeline`, `PATCH /deliveries/:id/status` | authenticated with role checks |
| Deliveries (owner) | `GET /deliveries`, `POST /deliveries/assign` | owner |
| Catalog | `GET /catalog/products` | authenticated |
| Inventory | `GET /catalog/inventory`, `GET /catalog/inventory/movements`, `POST /catalog/products`, `PATCH /catalog/products/:id`, `POST /catalog/products/:id/archive`, `POST /catalog/products/:id/restock` | owner |
| Admin | `GET /admin/customers`, `GET /admin/customers/:id`, `GET /admin/riders`, `GET /admin/riders/performance`, `POST /admin/riders`, `PATCH /admin/riders/:id`, `GET /admin/assignments`, `GET/POST/PATCH/DELETE /admin/expenses`, `GET/PATCH /admin/settings` | owner |
| Sales | `GET /sales`, `GET /sales/summary`, `GET /sales/export.csv` | owner |
| Feedback | `GET /feedback/mine`, `POST /feedback` | customer |
| Feedback (owner) | `GET /feedback`, `POST /feedback/:id/resolve` | owner |
| Reports | `GET /reports/dashboard`, `GET /reports/:type`, `GET /reports/:type/export` | owner |
| Notifications | `GET /notifications`, `PATCH /notifications/read-all`, `PATCH /notifications/:id/read` | authenticated |

Example order payload:

```json
POST /api/orders
{
  "deliveryType": "rush",
  "items": [{ "productId": "<uuid>", "quantity": 2 }],
  "instructions": "Leave at the gate"
}
```

Scheduled orders also require `"scheduledDate": "2026-12-01"` and `"scheduledTime": "10:30"` (24-hour `HH:MM`).

---

## 10. Deployment to Vercel

1. Push the `AquaLink` folder to a Git repository.
2. In Vercel, **Import Project** and select that repository. Set the root directory to `AquaLink` if the repo contains other folders.
3. Framework preset: **Other**. Build command: none. Output: not required (`vercel.json` defines builds).
4. Add the environment variables from section 6.3 in **Project Settings → Environment Variables** for Production (and Preview if desired). Set `NODE_ENV=production`; Vercel makes cookies `Secure` automatically.
5. Deploy. `api/index.js` serves the Express app for `/api/*`; `public/**` is served statically. `vercel.json` also maps extensionless role URLs such as `/owner/dashboard` to the matching `.html` file and disables caching on API responses.
6. Confirm the Supabase schema/migrations are applied to the **production** project, then create the owner account and clear `OWNER_EMAILS` after the first owner login.
7. Replace all development passwords and review Supabase Auth settings (email confirmation, allowed redirects) before going live.

> COD is the only payment method in this version. Online payment gateways are not included.

---

## 11. Testing, troubleshooting, and maintenance

### Node tests

```bash
npm test
```

Runs 9 tests covering delivery-state transitions, CSV escaping, API error helpers, role middleware, response wrapping, static page delivery, protected endpoints, login validation, and JSON 404 handling.

### SQL integration tests (Docker, optional)

Requires Docker and a PostgreSQL 15 container with `AquaLink/supabase` mounted at `/sql`:

```bash
docker run -d --name aqualink-sql-test2 \
  -e POSTGRES_PASSWORD=postgres \
  -v "<absolute path>/AquaLink/supabase:/sql" \
  -p 55432:5432 postgres:15

docker exec aqualink-sql-test2 psql -U postgres -d postgres -c "create database aqualink;"
docker exec aqualink-sql-test2 psql -U postgres -d aqualink -v ON_ERROR_STOP=1 \
  -f /sql/tests/local-auth-shim.sql \
  -f /sql/schema.sql \
  -f /sql/migrations/001_row_level_security.sql \
  -f /sql/migrations/002_transaction_functions.sql \
  -f /sql/migrations/003_reporting_views.sql \
  -f /sql/migrations/004_grants.sql \
  -f /sql/tests/rpc-integration.sql
```

The last command prints `All AquaLink SQL integration assertions passed.` It verifies DB-side pricing, one-time stock deduction, owner-only assignment, rider-only status transitions with valid sequencing, duplicate-COD prevention, stock release on cancellation, and scheduled-order reservation creation. Rerun against a freshly created database after schema changes.

To also verify that RLS isolates tenants, run:

```bash
docker exec aqualink-sql-test2 psql -U postgres -d aqualink -v ON_ERROR_STOP=1 \
  -f /sql/tests/rls-integration.sql
```

This prints `All AquaLink RLS assertions passed.` It checks that customers see only their own orders, riders see only assigned deliveries, a rider cannot insert COD for another rider's order, and the owner sees all records.

### Browser/UX smoke check

After starting the app, log in as each role and verify: placing an order, owner approval and rider assignment, rider status updates and COD, owner dashboard figures, and customer tracking/feedback.

### Common issues

| Symptom | Fix |
| --- | --- |
| API returns `503` | `.env` missing or incomplete; verify all three Supabase variables and restart |
| API says `permission denied for table ...` | Run `supabase/migrations/004_grants.sql` in the SQL Editor |
| Login says "No profile found" | The `handle_new_user` trigger from `schema.sql` did not run; check `profiles` |
| "Only an owner can perform this action" | Create the first owner at `/owner/register.html` with `OWNER_BOOTSTRAP_CODE`, or add the email to `OWNER_EMAILS`, then clear both values |
| "Insufficient stock to approve" | Restock the product from Owner → Inventory; approval deducts stock, order creation does not |
| "You can only update deliveries assigned to you" | Rider must be assigned by the owner first; verify `deliveries.rider_id` |
| Generated page changes disappear | Edit `scripts/page-defs/*`, then run `npm run generate:pages` |
| RLS blocks a direct Supabase client | The Node API uses the service role; use the API or grant appropriate policies deliberately |

### Known test limitations

Live hosted CRUD was not exercised because real Supabase credentials were not supplied. Verification consisted of Node unit/smoke tests, PostgreSQL 15 SQL integration assertions using a local auth shim, and JavaScript syntax checks. Browser-level interaction testing was not automated.
