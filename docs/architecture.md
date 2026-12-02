# KharchFlow — Architecture

## 1. Purpose and status

KharchFlow is a multi-user expense tracker built as a portfolio-grade full-stack
SaaS. **Phase 1 — the Supabase backend — is applied to the live project and
verified.** It provides the schema, RLS, functions, triggers, Edge Function,
documentation and verification tooling. **Phase 2 — the React client — is
implemented** in `apps/web`: landing page, auth flows, dashboard, transactions,
accounts, budgets, categories, analytics, reports and settings, all reading and
writing through the typed Supabase client.

## 2. Stack

| Layer | Technology | Notes |
| --- | --- | --- |
| Database | Supabase PostgreSQL | NUMERIC money, TIMESTAMPTZ, UUID keys |
| Auth | Supabase Auth | Managed sessions, refresh tokens, email/password |
| API | Supabase REST (PostgREST) | Row Level Security is the authorization layer |
| Server logic | Postgres functions + triggers | Analytics, transfers, category deletion |
| Serverless | Supabase Edge Functions (Deno) | CSV export only, runs with the caller's JWT |
| Frontend | React 19 + TypeScript + Vite + Tailwind v4 | React Router, TanStack Query, RHF, Zod, Recharts |
| Types | `supabase gen types` | Generated from the live schema, never hand-written |

No Express, Prisma, Neon, MongoDB or second database. No service-role key is
used by the app; the Edge Function authenticates with the user's own JWT.

## 3. Repository layout

```
KharchFlow/
├── apps/
│   └── web/                    # Phase 2 React client (scaffold only for now)
│       ├── .env.example
│       └── src/types/          # generated database.types.ts lands here
├── packages/
│   └── shared/                 # constants, domain types, Zod validators
├── supabase/
│   ├── config.toml
│   ├── migrations/             # source of truth for the schema
│   ├── functions/
│   │   ├── _shared/            # cors.ts, csv.ts (tested with Vitest)
│   │   └── export-report/      # CSV export Edge Function
│   └── seed.sql
├── scripts/
│   └── verify-database.ts      # remote RLS/finance verification (rolled back)
├── tests/backend/              # Vitest unit tests (CSV escaping)
├── docs/
└── README.md
```

Backend and frontend never share implementation code: the frontend consumes the
database through PostgREST/RPC and the shared package only holds contracts
(constants, domain types, validation schemas).

## 4. Request flow

```
Browser (Phase 2)
  │  Supabase JS client with the publishable key + the user's access token
  ├─► PostgREST  ──► PostgreSQL  (RLS policies + CHECK/trigger validation)
  ├─► RPC        ──► Postgres functions (SECURITY INVOKER, RLS applies)
  └─► Edge Function /export-report
        │ verifies the JWT with supabase.auth.getUser()
        └─► PostgREST as that user (RLS applies) ──► CSV stream
```

Every path is authorized by the database, not by the client. The browser never
sends a trusted `user_id`; policies use `auth.uid()` and helper functions that
check ownership of related records.

## 5. Derived data policy

Nothing that can be computed is stored:

| Value | Source |
| --- | --- |
| Account balance | `opening_balance` + movements (`account_balances` view) |
| Income / expense totals | `transactions` rows (`get_financial_summary`) |
| Budget spend / remaining / usage | Expense rows inside the budget window (`budget_progress`) |
| Category breakdown, monthly trends | aggregate functions |

There are no denormalised totals and therefore no synchronisation bugs, no
stale dashboards and no double-counting of transfers.

### Balance rule

```
current_balance =
    opening_balance
  + sum(income  where account_id = account)
  - sum(expense where account_id = account)
  - sum(transfer where account_id = account)          -- money leaving
  + sum(transfer where transfer_account_id = account) -- money arriving
```

`opening_balance` is a starting point, not a cached total. Deleting an account
with transactions is blocked by a foreign key (NO ACTION) rather than silently
changing history.

### Budget rule

```
spent    = sum(expense.amount) where transaction_date between start_date and end_date
                              and (budget.category_id is null or transaction.category_id = budget.category_id)
remaining = amount - spent
usage     = round(spent / amount * 100, 2)
overspent = spent > amount
```

`category_id = null` is a total spending limit. Monthly budgets must align to a
calendar month, and a GiST exclusion constraint makes overlapping budgets for the
same scope impossible even under concurrent writes.

## 6. Authentication flow

1. Registration goes through Supabase Auth (`signUp` with `full_name` metadata).
2. An `auth.users` insert trigger creates the matching `profiles` row
   (`SECURITY DEFINER`, pinned `search_path`, EXECUTE revoked).
3. Email confirmation follows the project's Auth settings; the client handles the
   confirmed and pending states.
4. Sessions, refresh tokens and expiry are fully managed by `supabase-js`.
   There is no custom JWT handling and no token storage code.
5. Email changes in Auth are mirrored into `profiles.email` by a trigger.
6. Protected routes (Phase 2) rely on the Supabase session plus RLS — an
   unauthenticated request returns no rows, it never returns another user's data.

## 7. Migration workflow

Migrations are the only way the remote schema changes:

```bash
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db push            # after review/approval
npx supabase gen types typescript --linked --schema public > apps/web/src/types/database.types.ts
```

Order and responsibilities:

| File | Contents |
| --- | --- |
| `001_initial_schema.sql` | extensions, enums, five tables, constraints |
| `002_rls_policies.sql` | ownership helpers, RLS policies, grants |
| `003_database_functions.sql` | views, analytics RPCs, transfer and delete-category RPCs |
| `004_triggers.sql` | profile provisioning, updated_at, integrity checks |
| `005_seed_categories.sql` | 15 system categories (idempotent) |
| `006_indexes.sql` | indexes for listing, filtering and budget lookups |

`seed.sql` deliberately inserts no financial data.

## 8. Free-tier budget

Design choices that keep the project inside Supabase Free and Vercel Hobby:

- Indexed queries and aggregates in one round trip instead of client-side scans.
- Edge Functions used only for CSV export (well under 500k invocations/month).
- No Realtime subscription on the dashboard (2M messages/month limit not needed).
- No file storage: reports are generated on demand and streamed to the browser.
- Database size is tiny (NUMERIC rows + a handful of indexes).
- Free projects pause after a week of inactivity — the README calls this out.

## 9. Frontend implementation

A feature-based React 19 app lives under `apps/web/src/features/*`. It consumes
exactly the views and RPCs documented in `docs/api-documentation.md`.

**Structure**

- `app/` — `App.tsx`, `router.tsx` (lazy routes, guards) and providers (theme,
  TanStack Query, auth).
- `components/` — `ui/` primitives (button, input, modal, card, badge, progress),
  `layout/` (sidebar, drawer, bottom nav, topbar, page header), `common/`
  (stat card, empty/error/loading states, pagination, filters, date range,
  confirm dialog) and `charts/`.
- `features/<domain>/` — page, components and query hooks per domain; all
  Supabase calls sit in `src/services/*`.
- `lib/` — the single Supabase client, money and date helpers, error
  translation, query keys and cache invalidation.

**Data flow**

1. A page renders a hook (`useFinancialSummary`, `useTransactions`, …).
2. The hook calls a typed service, which calls PostgREST or an RPC with the
   caller's JWT. RLS decides what comes back.
3. Mutations invalidate `accounts`, `transactions`, `budgets` and `analytics`
   together, because one transaction changes balances, budget spend and charts.

**Derived values stay server-side.** The dashboard reads `account_balances`,
`budget_progress`, `get_financial_summary`, `get_total_balance`,
`get_monthly_trends`, `get_category_breakdown` and `get_budget_utilization`. The
client only sums amounts for display groupings (for example the total of active
budgets), always in integer minor units.

**Responsive shell.** Fixed sidebar from `lg`, slide-over drawer below it, plus a
five-item bottom bar on phones. Transaction tables become cards under `md`, and
layouts are built for 320–1440 px with no horizontal page overflow.

**Theme.** Ten palettes — five light (Classic Light, Emerald, Ocean Blue,
Lavender, Warm Sand) and five dark (Classic Dark, Midnight, Dark Emerald, Deep
Ocean, Graphite) — plus a "match system" mode. A palette is one id applied as
`data-theme` on `<html>`; every colour in the UI resolves through CSS custom
properties in `index.css`, so charts, cards, tables, modals, navigation and
forms all change together and no component hardcodes a colour. `.dark` is
derived from the chosen palette, never from the OS alone, so `dark:` utilities
cannot disagree with the tokens. The choice is persisted in `localStorage` and
applied before the first paint by `applyInitialTheme()` in `main.tsx`; hovering
a palette in Settings previews it on the live page without saving. The schema
has no theme column, so it is intentionally not written to the database.

**App Lock.** Settings → Security. A PIN (4–8 digits) is stretched with
PBKDF2-SHA-256 (210k iterations, random salt) through Web Crypto and only the
hash plus salt are stored in `localStorage`. Biometrics use WebAuthn with a
platform authenticator and `userVerification: 'required'`; only the credential id
is kept, and biometric data never leaves the device. `AppLockGate` replaces the
authenticated shell with the lock screen (children unmount, the query cache is
cleared), locking on inactivity, on backgrounding or on demand. It is a privacy
screen on one device, not an authorisation boundary: Supabase Auth and RLS still
govern every row.

**Historical records.** Accounts carry an `opening_date`, and transactions may be
dated on or after it — including back-dated income, expenses and transfers. The
rule lives in a database trigger, not only in the form, so the API and service
role obey it too. See `docs/database-schema.md`.

**Installation (PWA).** `public/manifest.webmanifest` declares the name, short
name, icons, `standalone` display and the brand colours; `public/sw.js` precaches
the shell, the manifest and the icons, serves `/assets/*` cache-first, and keeps
navigation requests network-first so a new deploy is picked up on the next load.
The worker ignores every non-GET, cross-origin and `/rest|/auth|/storage|
/functions|/realtime` request, so Supabase traffic, tokens and financial rows are
never written to disk. `lib/pwa.ts` captures `beforeinstallprompt` before React
mounts (`initPwa()` in `main.tsx`), tracks `appinstalled` and
`display-mode: standalone`, and falls back to per-platform manual instructions;
the Settings card simply renders that state.

**CSV export.** `services/reports.ts` calls the `export-report` Edge Function with
the session token. While that function is undeployed (HTTP 404), it runs the same
RLS-scoped query in the browser and renders the CSV with the shared
`supabase/functions/_shared/csv.ts` serializer, surfacing a notice so the user
knows which path produced the file.
