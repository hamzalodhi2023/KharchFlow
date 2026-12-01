# SpendWise

A multi-user expense tracker built as a production-minded full-stack portfolio
project. Both phases are implemented: the Supabase backend is applied to the live
project and verified, and the React client is complete, responsive and connected
to it.

---

## Status

| Phase | Scope | State |
| --- | --- | --- |
| **1 — Backend** | PostgreSQL schema, RLS, functions, triggers, Edge Function, docs, verification tooling | Applied to the live project; `db lint` clean; 49/49 direct-DB and 31/31 live-API checks pass |
| **2 — Frontend** | React + Vite + Tailwind app, all pages, TanStack Query, charts, ten themes, App Lock, installable PWA | Implemented; 56 unit/component tests and a production build pass |

Migrations 001–007 are applied to the project `gpnnjaytrvzmgdxryaal` (007 adds
`public.delete_own_account()`), and `apps/web/src/types/database.types.ts` was
generated from 001–006 and then extended by hand for the one pending
column/object below. Migration `008_account_opening_date.sql` is included in the
repository but has **not been applied yet** — applying it needs the project
owner's approval:

- Account deletion (007) is live: Settings → Security → Delete account works for
  every signed-in user.
- Until 008 is applied, accounts save without an opening date. The form says so
  with a warning instead of failing, balances still come from the existing view,
  and back-dated transactions remain limited by the old rule. The browser-side
  date validation is already active.

The `export-report` Edge Function is deliberately **not deployed** yet; the
client detects that at runtime and generates CSV exports itself under RLS.

## What the backend provides

- **Normalised schema** — `profiles`, `accounts`, `categories`, `transactions`,
  `budgets` with UUID keys, `NUMERIC(14,2)` money, `TIMESTAMPTZ` timestamps and
  CHECK constraints that encode business rules.
- **Transfers as one row** (source `account_id` + `transfer_account_id`), so they
  are atomic by construction and never counted as income or expenses.
- **Row Level Security on every table** with ownership checks for related
  records (a transaction cannot reference another user's account or category).
  System default categories are readable by all users and writable by none.
- **Derived data, never cached** — balances, budget spend, remaining amount and
  usage percentage are computed from transactions.
- **Analytics RPCs** — financial summary, total balance, category breakdown, top
  spending categories, monthly trends, budget utilization.
- **Safe category deletion** — categories in use require a same-type
  reassignment, applied in one transaction.
- **Self-service account deletion** — a `SECURITY DEFINER` RPC scoped to
  `auth.uid()` erases the caller's rows and their `auth.users` record, so no
  service-role key is needed anywhere in the app.
- **Atomic transfers** through `create_transfer` with explicit ownership checks.
- **Profile provisioning trigger** on `auth.users`, plus email sync.
- **CSV export Edge Function** that runs with the caller's JWT (no service role)
  and escapes spreadsheet formula injection.
- **Two-user verification script** that proves data isolation and correct
  financial math, then rolls everything back.

## Technology

| Area | Choice |
| --- | --- |
| Database / Auth / API | Supabase (`PostgreSQL`, `Auth`, RLS, PostgREST) |
| Server logic | PostgreSQL functions + triggers, Supabase Edge Functions (Deno) |
| Shared contracts | TypeScript, Zod (`packages/shared`) |
| Tests | Vitest (CSV escaping), `scripts/verify-database.ts` (live RLS/finance), libpg_query syntax check |
| Frontend | React 19, Vite, TypeScript strict, Tailwind v4, React Router, TanStack Query, RHF + Zod, Recharts, Lucide, Sonner |

No Express, Prisma, Neon, MongoDB or second database.

## Repository structure

```
SpendWise/
├── apps/web/                     # React client
│   ├── .env.example
│   └── src/
│       ├── app/                  # App, router, providers
│       ├── components/           # ui, layout, common, charts
│       ├── features/             # auth, dashboard, transactions, accounts,
│       │                         # budgets, categories, analytics, reports,
│       │                         # settings, landing
│       ├── hooks/ lib/ services/ # query hooks, Supabase client, formatting
│       └── types/                # generated database.types.ts
├── packages/shared/              # constants, domain types, Zod schemas
│   └── src/{constants,types,validators}
├── supabase/
│   ├── config.toml
│   ├── migrations/
│   │   ├── 001_initial_schema.sql
│   │   ├── 002_rls_policies.sql
│   │   ├── 003_database_functions.sql
│   │   ├── 004_triggers.sql
│   │   ├── 005_seed_categories.sql
│   │   ├── 006_indexes.sql
│   │   ├── 007_delete_account.sql
│   │   └── 008_account_opening_date.sql
│   ├── functions/
│   │   ├── _shared/{cors,csv}.ts
│   │   └── export-report/index.ts
│   └── seed.sql
├── scripts/
│   ├── check-sql.ts
│   ├── pg-query-emscripten.d.ts
│   ├── set-db-credentials.sh
│   └── verify-database.ts
├── tests/backend/
│   ├── budget-validation.test.ts
│   └── csv.test.ts
├── docs/
│   ├── architecture.md
│   ├── database-schema.md
│   ├── security.md
│   └── api-documentation.md
├── package.json
├── tsconfig.base.json
├── vitest.config.ts
└── README.md
```

## Prerequisites

- Node.js 20+ (validated on Node 24) and npm.
- An **existing Supabase project** (Free plan is enough). This repository does
  not create projects and does not provide local PostgreSQL or Docker.
- Supabase CLI — installed as a dev dependency, use `npx supabase`.

## Setup against the existing Supabase project

1. Install dependencies:

   ```bash
   npm install
   ```

2. Authenticate the CLI (opens a browser, stores a token locally):

   ```bash
   npx supabase login
   ```

3. Link the existing project (project ref is the subdomain of the project URL):

   ```bash
   npx supabase link --project-ref <project-ref>
   ```

   Linking is only needed for the `--linked` shortcuts. The scripts in this
   repository also work from a connection string alone (steps 3b–4), which is
   the path that keeps the database password out of chat, out of shell history
   and out of the process list.

3b. Store the connection string locally (once). Copy the **Session pooler** URI
   from *Dashboard → Project Settings → Database → Connection string*, then:

   ```bash
   npm run db:credentials
   ```

   It prompts with hidden input, writes `SUPABASE_DB_URL` into the gitignored
   `.env`, sets the file to `0600` and never prints the value. You can also edit
   `.env` by hand instead.

4. **Review the migrations** in `supabase/migrations/`, then apply them:

   ```bash
   # with a linked project
   npx supabase db push

   # or with SUPABASE_DB_URL in .env
   set -a; . ./.env; set +a; npm run db:push:url
   ```

   `db push` asks for the database password of the project. The migrations only
   create objects (`CREATE TABLE/VIEW/FUNCTION/POLICY/INDEX`); they contain no
   `DROP`, `TRUNCATE` or data-destructive statements.

5. Generate the TypeScript database types:

   ```bash
   npm run db:types
   ```

   The output is written to `apps/web/src/types/database.types.ts` and must be
   regenerated after every migration (`--linked`, or `npm run db:types:project`
   with `SUPABASE_PROJECT_ID`).

6. Verify the backend against the project:

   ```bash
   # direct Postgres: RLS, transfers, budgets, analytics, category deletion
   # SUPABASE_DB_URL = session-pooler connection string, in a gitignored .env
   npm run verify:db

   # real Auth + Data API: sign-in, JWTs, RLS over PostgREST, CSV export path
   set -a; . ./.env; . ./apps/web/.env.local; set +a
   npm run verify:auth
   ```

   `verify:db` creates two users, exercises RLS, transfers, budgets, analytics
   and category deletion, then **rolls the whole transaction back** — the project
   is left exactly as it was.

   `verify:auth` signs two throwaway users in through GoTrue, drives the whole
   feature set over the real Data API and RPCs, replays the `export-report`
   query and CSV renderer, then **deletes the two users it created** (`auth.users`
   cascade removes their profiles, accounts, transactions, budgets and custom
   categories). Existing data is never touched.

## Environment variables

| Variable | Where | Secret |
| --- | --- | --- |
| `VITE_SUPABASE_URL` | `apps/web/.env.local` | no |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | `apps/web/.env.local` | no (public key) |
| `SUPABASE_PROJECT_ID` | root `.env`, only for type generation | no |
| `SUPABASE_DB_URL` | root `.env`, only for `verify:db` / `verify:auth` / `db:*:url` | **yes** |

Templates: `.env.example` and `apps/web/.env.example`. Everything else
(`.env`, `.env.local`, `supabase/.temp/`) is gitignored. The `service_role` key is
never used by the app, the Edge Function or the scripts, and must never be placed
in a `VITE_` variable.

## Development commands

| Command | Purpose |
| --- | --- |
| `npm run typecheck` | Strict TypeScript check of the shared package **and** `scripts/` |
| `npm test` | Vitest unit tests (CSV escaping, budget validation, migration contract) |
| `npm run check:sql` | Parse every migration with the PostgreSQL grammar |
| `npm run verify:db` | Live RLS/finance verification through Postgres (rolled back) |
| `npm run verify:auth` | Live Auth + Data API verification with real JWTs, then cleanup |
| `npm run db:credentials` | Store `SUPABASE_DB_URL` in `.env` with a hidden prompt |
| `npm run db:migrations:url` | Compare local vs remote migration history |
| `npm run db:push:url` | Apply pending migrations through `SUPABASE_DB_URL` |
| `npm run db:lint:url` | `supabase db lint` through `SUPABASE_DB_URL` |
| `npm run db:types:url` | Generate `database.types.ts` through `SUPABASE_DB_URL` |
| `npm run db:types` | Regenerate database types from the linked project |
| `npm run db:lint` | `supabase db lint` against the linked project |
| `npm run functions:serve` | Serve `export-report` locally |
| `npm run functions:deploy` | Deploy `export-report` to the project |

## Edge Function

`supabase/functions/export-report` streams real user-owned transactions as CSV for
a date range (max 366 days, 20,000 rows). It authenticates the caller with
`supabase.auth.getUser()` and forwards the bearer token to PostgREST, so RLS
applies to the export. No service-role key is used.

```bash
npx supabase functions serve export-report   # local, uses the linked project's keys
npx supabase functions deploy export-report
```

After deployment it is reachable at
`https://<project-ref>.supabase.co/functions/v1/export-report`. See
`docs/api-documentation.md` for the request/response contract.

## Testing

Current automated checks:

```bash
npm run typecheck && npm test && npm run check:sql
```

- `tests/backend/csv.test.ts` — 8 tests for RFC 4180 quoting, CRLF handling and
  formula-injection neutralisation.
- `tests/backend/budget-validation.test.ts` — 12 tests: calendar-month alignment
  (including 31-day and leap-February months), custom ranges, amount precision,
  plus contract tests that fail if the GiST exclusion constraint or the
  budget-reassignment guard disappears from the migrations.
- `scripts/check-sql.ts` — parses all migrations and `seed.sql` with libpg_query.
- `scripts/verify-database.ts` — live checks: schema state, default categories,
  profile provisioning, account balances, transfer exclusion from analytics,
  budget math, overlap and monthly-alignment constraints (identical, partial,
  adjacent and total-budget cases), budget-reassignment conflict handling,
  category reassignment, cross-user read/write/spoof attempts, `anon` denial and
  system-category protection.

- `apps/web/src/**/*.test.{ts,tsx}` — 56 frontend tests with Vitest + React Testing
  Library: decimal-safe money math, calendar-date edges (leap February), error
  translation, pagination, route guards, transaction-form validation (including
  the transfer destination rule), the delete-account confirmation flow (password
  plus typed `DELETE` confirmation, success, wrong password, permission
  failure), the install-app card (unsupported browser, manual Add to Home Screen
  steps, native prompt, installed state), the theme catalogue (five light + five
  dark palettes, a CSS token block per palette, legacy-value migration,
  palette-derived mode, persistence and per-mode restore) and App Lock (salted
  PBKDF2 hash only, wrong or too-short PIN rejection, locked-on-reload, in-memory
  lock/unlock, credential retention across a PIN change, settings clamping,
  disable, and biometrics correctly reported unavailable where WebAuthn is
  missing). The lock gate itself is tested too: while locked the screen replaces
  the authenticated shell, protected markup is absent from the document, and no
  biometric button appears unless an authenticator is enrolled.

Verified against the live project: `supabase db lint` reports no schema errors,
`npm run verify:db` passes 49/49 checks inside a rolled-back transaction and
`npm run verify:auth` passes 31/31 checks with real GoTrue sessions (then deletes
its throwaway users). See `docs/security.md`.

## AI Finance Agent

SpendWise includes an AI Finance Agent powered by Google Gemini. It runs as a
Supabase Edge Function (`supabase/functions/ai-agent`) so the `GEMINI_API_KEY`
never reaches the browser. See `docs/ai-agent.md` for configuration and safety
notes. The agent is available at `/ai` in the app.

## Deployment

- **Backend** — Supabase Free (existing project). Free tier: 500 MB database,
  5 GB egress, 500k Edge Function invocations/month, 50,000 MAU, 2 active
  projects; projects pause after one week of inactivity.
- **Frontend** — `npm run build:web` emits static files in `apps/web/dist` for any
  static host (Vercel Hobby fits), with `VITE_SUPABASE_URL` and
  `VITE_SUPABASE_PUBLISHABLE_KEY` set at build time. The host must serve
  `index.html` for unknown paths so client-side routes resolve. A single
  `apps/web/vercel.json` holds the SPA rewrite
  `{"source": "/(.*)", "destination": "/index.html"}`; it lives beside the
  Vite app because Vercel reads `vercel.json` from the project's **Root
  Directory**, which is set to `apps/web` (the repository root has no `build`
  script, so a root-directory project could not build).
- **PWA files** — `manifest.webmanifest`, `sw.js` and `icons/*` are published from
  `apps/web/public`, so they are served from the site root with no extra host
  configuration. Installation needs HTTPS; `localhost` is exempt. Bump
  `CACHE_NAME` in `sw.js` whenever the precached shell changes.

## Security

See `docs/security.md` for the RLS matrix, ownership helpers, trigger-level
checks, privilege grants, secret handling and the verification strategy.
Highlights:

- `auth.uid()` is the only source of ownership; client-supplied ids are never
  trusted.
- Views use `security_invoker = true` so they cannot bypass RLS.
- `SECURITY DEFINER` is limited to the two auth triggers, with pinned
  `search_path` and revoked EXECUTE.
- `anon` has no table privileges and TRUNCATE/REFERENCES/TRIGGER are revoked
  from API roles.
- CSV cells starting with `=`, `+`, `-`, `@`, TAB or CR are neutralised.

## Documentation

- [`docs/architecture.md`](docs/architecture.md) — stack, request flow, derived
  data rules, migration workflow, free-tier decisions.
- [`docs/database-schema.md`](docs/database-schema.md) — tables, enums,
  relationships, constraints, views, functions, triggers, indexes.
- [`docs/security.md`](docs/security.md) — authentication, RLS policies,
  defence-in-depth triggers, secrets, CSV injection, verification.
- [`docs/api-documentation.md`](docs/api-documentation.md) — PostgREST patterns,
  RPC catalogue, Edge Function contract, error handling.

## Screenshots

Not committed. Run `npm run dev` and open `http://127.0.0.1:5173` to see the app;
images are only added when real screenshots have been captured.

## Frontend

```bash
npm run dev        # Vite dev server on 127.0.0.1:5173
npm run test:web   # Vitest + React Testing Library
npm run build:web  # production build into apps/web/dist
```

Public routes: `/` (landing), `/sign-in`, `/sign-up`, `/forgot-password`,
`/reset-password`. Protected routes: `/dashboard`, `/transactions`, `/accounts`,
`/budgets`, `/categories`, `/analytics`, `/reports`, `/settings`.

- **Server state** — TanStack Query; one typed Supabase client; every mutation
  invalidates balances, transactions, budgets and analytics together.
- **Forms** — React Hook Form with the shared Zod schemas in `packages/shared`, so
  the browser and database agree on money precision, date ranges and the
  monthly-budget rule.
- **Money** — all arithmetic goes through integer minor units (`src/lib/money.ts`);
  displayed totals come from database views and RPCs, never from summed lists.
- **Theme** — five light palettes (Classic Light, Emerald, Ocean Blue, Lavender,
  Warm Sand) and five dark palettes (Classic Dark, Midnight, Dark Emerald, Deep
  Ocean, Graphite), plus system mode. Settings → Appearance previews a palette on
  hover and saves it on click; the top-bar switch restores the last palette used
  in each mode. Stored in `localStorage` because the schema has no theme column
  and applied before first paint so a reload never flashes the wrong colours.
- **App Lock** — Settings → Security. Optional PIN (4–8 digits, PBKDF2-SHA-256
  hash only) with optional device biometrics through WebAuthn platform
  authenticators (`userVerification: 'required'`). Locks on inactivity, when the
  app goes to the background, or on demand. While locked the authenticated shell
  is unmounted and the query cache is cleared. The lock is a privacy screen on
  that device; Supabase Auth and RLS remain the security boundary, and biometric
  data is never stored.
- **Historical accounts and transactions** — every account has an opening date,
  so an account added today can still carry records from before today. The
  opening balance means the balance *on* that date, and the current balance is
  derived from movements dated on or after it. Editing an opening date or balance
  recalculates every balance, budget and report.
- **Install app (PWA)** — Settings → Preferences. A web app manifest, 192/512
  icons (plus a maskable icon and an iOS touch icon) and a service worker make
  SpendWise installable on Android, iOS/iPadOS, Windows, Linux and macOS. The
  card calls the captured `beforeinstallprompt` event when the browser offers one
  and otherwise shows that browser's own steps (Share → Add to Home Screen,
  File → Add to Dock, menu → Install this site as an app). `appinstalled` and
  `display-mode: standalone` keep the state accurate.
- **Delete account** — Settings → Security. The dialog warns the deletion is
  permanent and requires both the current password and a typed `DELETE` before
  the button unlocks. The password is re-checked with Supabase Auth
  (`signInWithPassword`), then the `delete_own_account` RPC runs, the session and
  query cache are cleared, and the app redirects to the landing page with a
  success toast.

### Known frontend limitations

- The `accounts` table has no description column, so accounts are described by
  name, type, currency and opening balance only.
- Theme and App Lock are device-local (the schema has no columns for either).
  Currency and timezone are persisted on `profiles`.
- Email links (confirmation, password reset) need the app origin in Supabase's
  redirect allowlist; otherwise the link falls back to the project's Site URL.
- Account deletion requires migration `007_delete_account.sql`, which is
  applied. If the function is ever missing again (for example on a fresh
  database), the dialog reports that deletion is not enabled on the deployment.
- Migration `008_account_opening_date.sql` is not applied yet, so opening dates
  are collected and validated in the browser but not persisted. The card keeps
  showing the account's creation date until the migration runs.
- App Lock protects the screen, not the account: it cannot resist someone with
  access to the unlocked device profile, and it is deliberately not a substitute
  for signing out.
- The CSV export prefers the `export-report` Edge Function but falls back to a
  browser-generated file (same RLS-scoped query) while the function is undeployed.
- Currency formatting follows the profile's currency; there is no conversion, and
  the combined balance warns when accounts use more than one currency.
- The service worker caches only the app shell, manifest, icons and hashed
  assets. Financial data is never cached: an installed app that is offline can
  open the shell but cannot load or save records until the connection returns.
