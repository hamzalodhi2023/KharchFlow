# SpendWise — Security Model

## 1. Principles

1. **The database is the authorization boundary.** Hiding buttons is UX, not
   security; every table is protected by RLS.
2. **The browser never asserts identity.** `user_id` comes from `auth.uid()`,
   never from request bodies, query strings or client state.
3. **Related records are validated too.** A transaction may only reference an
   account or custom category owned by the same user.
4. **Public config only in the client.** The publishable/anon key is safe to
   ship; the `service_role` key never leaves the server.
5. **Least privilege.** `anon` has no access to application tables; RPC EXECUTE
   is granted to `authenticated` only.

## 2. Authentication

- Supabase Auth owns credentials, sessions, refresh tokens and expiry.
- No custom JWT signing, no manual token storage in `localStorage` by app code —
  `supabase-js` persists and refreshes the session.
- Password change uses `auth.updateUser`; recovery uses
  `resetPasswordForEmail` with the redirect URL configured in the project.
- Expired/invalid sessions surface as `401` from PostgREST, and RLS returns zero
  rows for anonymous reads.
- Email confirmation follows the project's Auth settings. If confirmations are
  enabled, signup returns a user without a session until the link is used.

## 3. RLS matrix

| Table | SELECT | INSERT | UPDATE | DELETE |
| --- | --- | --- | --- | --- |
| `profiles` | own row | own id | own row | — (cascade from Auth) |
| `accounts` | `user_id = auth.uid()` | own `user_id` | own row, ownership re-checked | own row |
| `categories` | defaults **or** own | own, `is_default = false` | own custom only | own custom only |
| `transactions` | own | own + related accounts/category ownership | own + related ownership | own |
| `budgets` | own | own + usable category | own + usable category | own |

`FORCE ROW LEVEL SECURITY` is intentionally **not** used: it would also apply to
the table owner and break migrations/seed routines. The `postgres` role and
`service_role` bypass RLS by design — which is exactly why the browser never gets
those keys.

### Policy implementation notes

- Predicates use `(select auth.uid())` so PostgreSQL evaluates it once per
  statement instead of once per row.
- Policies are declared `TO authenticated`; `anon` is additionally denied with
  `REVOKE ALL` on the tables.
- Category visibility allows `is_default` rows with `user_id IS NULL`, because
  defaults are shared reference data. Write policies require
  `user_id = auth.uid() AND NOT is_default`, so defaults are read-only through
  the API.

## 4. Ownership helper functions

`is_owned_account(uuid)` and `is_category_usable(uuid)` are `SECURITY INVOKER`
with `search_path = ''` and fully qualified names. They are used inside
`transactions`/`budgets` policies and by `create_transfer`. Invoker rights mean
RLS of the referenced table still applies, so the helpers cannot be tricked into
revealing or accepting a foreign row.

EXECUTE is revoked from `PUBLIC` and `anon` and granted to `authenticated`.

## 5. Defence in depth (triggers)

RLS covers API traffic. Triggers cover every write path, including future
service-role scripts:

- `validate_transaction_consistency`: source/transfer accounts belong to the
  transaction owner; the category is a default or owned custom category; the
  category type matches the transaction type; transfers carry no category.
- `validate_budget_consistency`: budgets target expense categories only.
- `categories_prevent_type_change`: a category type cannot change while
  transactions or budgets reference it.
- `handle_new_user` / `handle_user_email_updated`: `SECURITY DEFINER` with
  `search_path = ''`, EXECUTE revoked from `public`, `anon` and `authenticated`.

## 6. Cross-user verification

`npm run verify:db` connects to the project and, inside a transaction that is
always rolled back, creates two users and checks:

- each user only sees its own accounts, transactions, budgets and profile;
- spoofing `user_id`, using another user's account, category or budget, and
  updating/deleting another user's rows are all rejected;
- analytics (`get_financial_summary`, `get_monthly_trends`, `get_total_balance`)
  never include another user's rows;
- `anon` cannot read application tables;
- system categories cannot be renamed or deleted;
- transfers cannot leave the account owner's scope;
- overlapping budgets are rejected (identical ranges, partial overlaps, a second
  total-spending budget for the same month) while adjacent ranges are accepted;
- `delete_category` refuses a reassignment that would overlap an existing budget
  and leaves the category intact when it does.

Because everything runs in one rolled-back transaction, no test users or rows
remain in the project.

`npm run verify:auth` proves the same boundaries through the public transport
instead of a direct connection: two users are provisioned, signed in through
GoTrue (password grant), and every request is made with a real access token
against PostgREST and the RPC endpoints. It covers sign-in, token refresh,
sign-out revocation, profile provisioning, the 15 seeded categories, accounts,
income/expense rows, `create_transfer`, budgets, `budget_progress` and the
analytics RPCs, then repeats the cross-user attacks (foreign account, spoofed
`user_id`, foreign custom category, by-id select/update/delete, transfer out of
the other user's account). It also replays the exact `export-report` query and
CSV renderer to show a caller only ever receives its own rows, and that
formula-injection cells are neutralized. The two throwaway users are deleted at
the end, and a residue check confirms nothing was left behind.

## 7. Transport surface

- PostgREST: HTTPS, caller JWT, RLS enforced.
- RPC functions: `SECURITY INVOKER`, explicit `auth.uid()` filters, EXECUTE
  restricted to `authenticated`.
- Views: `security_invoker = true`; otherwise a view owned by `postgres` would
  bypass RLS.
- Edge Function `export-report`: requires `Authorization: Bearer <access_token>`,
  calls `auth.getUser()` before querying, uses the anon key plus the caller's
  header (never `service_role`), caps the date range at 366 days and rows at
  20,000, and sets `Cache-Control: no-store`.

## 8. CSV formula injection

Every exported cell passes through `escapeCsvCell`:

- cells starting with `=`, `+`, `-`, `@`, TAB or CR get a leading `'`;
- pure numeric values (including negative amounts) stay numeric;
- quotes, commas and newlines are RFC 4180 quoted/doubled;
- CRLF is normalized so one record cannot break the layout.

Unit tests in `tests/backend/csv.test.ts` cover these cases.

## 9. Secrets handling

| Secret | Where it may live | Never |
| --- | --- | --- |
| Project URL | browser env, docs | — |
| Publishable/anon key | browser env (`.env.local`) | — |
| `service_role` key | server tooling only, if ever needed | browser bundle, Git, chat |
| DB password / connection string | local gitignored `.env` for CLI/verification | source files, client code |
| Supabase access token | CLI credentials store only | repository |

`.gitignore` excludes every `.env*` file except the templates, plus
`supabase/.temp/` (CLI link metadata). Error messages returned to the client are
generic; details are logged server-side only.

## 10. Known limitations

- A leaked `service_role` key bypasses RLS — it must never be shipped or shared.
- Rate limiting is delegated to Supabase's platform limits; the app adds no
  custom throttle.
- Audit logging of who changed what is out of scope for this version.
- Storage is unused, so there are no bucket policies to review.
