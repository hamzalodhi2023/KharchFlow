# KharchFlow — API Documentation

KharchFlow has no custom HTTP API server. The client talks to Supabase directly:
PostgREST for tables/views, Postgres functions for analytics and transfers, and
one Edge Function for CSV export. All calls are made with the publishable key and
the signed-in user's access token.

## 1. Client initialization (Phase 2)

```ts
import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/types/database.types'

export const supabase = createClient<Database>(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
)
```

`database.types.ts` is generated; see `npm run db:types`.

## 2. Tables (PostgREST)

| Resource | Access |
| --- | --- |
| `profiles` | own row only |
| `accounts` | own rows |
| `categories` | system defaults (read-only) + own custom |
| `transactions` | own rows |
| `budgets` | own rows |
| `account_balances` (view) | own accounts with computed balance |
| `budget_progress` (view) | own budgets with derived spend |

### List transactions with filters and pagination

```ts
const from = (page - 1) * pageSize
const { data, error, count } = await supabase
  .from('transactions')
  .select(
    '*, category:categories(id,name,color,icon), account:accounts!transactions_account_id_fkey(id,name,account_type), transfer_account:accounts!transactions_transfer_account_id_fkey(id,name,account_type)',
    { count: 'exact' },
  )
  .gte('transaction_date', dateFrom)
  .lte('transaction_date', dateTo)
  .eq('type', type)                 // optional
  .eq('account_id', accountId)      // optional
  .eq('category_id', categoryId)    // optional
  .ilike('title', `%${search}%`)    // optional
  .order('transaction_date', { ascending: false })
  .order('created_at', { ascending: false })
  .range(from, from + pageSize - 1)
```

### Create an income / expense

```ts
await supabase.from('transactions').insert({
  user_id: (await supabase.auth.getUser()).data.user!.id,
  title: 'Groceries',
  amount: 4500,
  type: 'expense',
  account_id: accountId,
  category_id: categoryId,
  transaction_date: '2026-11-26',
  payment_method: 'card',
})
```

`user_id` must equal the caller; RLS rejects anything else. The client still
sends it because the column is `NOT NULL`, but it is never trusted.

`transaction_date` may be historical. It must be on or after the account's
`opening_date` (and, for a transfer, on or after the destination's opening date);
the database enforces this with `23514`, so back-dating is possible without ever
producing a balance that contradicts the account's history.

### Create and edit accounts

`accounts` accepts `opening_balance` and `opening_date` (migration 008). The
opening balance is the real balance **on** the opening date, not a cached total —
`account_balances` derives `current_balance` from the movements dated on or after
that day. Changing either value recalculates balances, budgets and every report;
no recomputation is triggered from the client. Until migration 008 is applied,
`opening_date` is omitted by the service (detected from `PGRST204`/`42703`) and
the form reports that the date was not stored.

### Create a transfer (atomic, RPC)

```ts
const { data, error } = await supabase.rpc('create_transfer', {
  p_from_account_id: bankId,
  p_to_account_id: walletId,
  p_amount: 10000,
  p_transaction_date: '2026-11-26',
  p_title: 'Move to wallet',
})
```

Rejected cases: same account, non-positive amount, unknown or foreign account, a
date before either account's opening date, or two accounts with different
currencies. A transfer writes exactly one row and never appears in income/expense
totals.

### Delete a category safely

```ts
// Fails with 23503 if the category is in use and no replacement is given.
await supabase.rpc('delete_category', {
  p_category_id: categoryId,
  p_reassign_to_category_id: fallbackCategoryId,
})
```

System categories always fail with `42501`. If one of the category's budgets
would overlap a budget the replacement already has for that period, the call
fails with `23P01` before writing anything — surface it as "That category has a
budget for this period; pick a different replacement" and let the user retry.

### Delete your own account

```ts
// 1. Re-authenticate: GoTrue verifies the password, so a stolen session alone
//    cannot delete the account. Invalid credentials are the only case reported
//    as a wrong password; rate limits and network errors surface unchanged.
await supabase.auth.signInWithPassword({ email: user.email, password: currentPassword })

// 2. No arguments: the database uses auth.uid(), never a client-supplied id.
await supabase.rpc('delete_own_account')

// 3. The auth row is gone, so only the local session can be cleared.
await supabase.auth.signOut({ scope: 'local' })
```

Provided by migration `007_delete_account.sql`, which is applied to the live
project. The function removes the caller's
transactions, budgets, accounts, custom categories and profile, then the
`auth.users` row, so every session and refresh token for that user is revoked.
It returns `void`; call it only after the current password has been verified and
the user has typed `DELETE`. An unauthenticated caller gets `42501`, and a
deployment without the migration returns `PGRST202` ("function not found"). No
service-role key is involved. Passwords are only ever sent to GoTrue, never to
PostgREST, and the RPC itself takes no password argument.

## 3. Analytics RPCs

| RPC | Arguments | Returns |
| --- | --- | --- |
| `get_financial_summary` | `p_start_date?`, `p_end_date?` | `total_income, total_expenses, net_savings, savings_rate, transaction_count, income_count, expense_count` |
| `get_total_balance` | — | numeric |
| `get_category_breakdown` | `p_start_date`, `p_end_date`, `p_type` (`income`/`expense`) | `category_id, category_name, category_color, category_icon, total, transaction_count, share_percentage` |
| `get_top_spending_categories` | `p_start_date`, `p_end_date`, `p_limit` | same shape as breakdown, ordered by spend |
| `get_monthly_trends` | `p_months` (default 6) | `month_start, month_label, income, expenses, net` |
| `get_budget_utilization` | `p_as_of?` | `budget_id, name, category_id, category_name, amount, period, start_date, end_date, spent, remaining, usage_percentage, is_overspent, is_current` |

Example — dashboard summary for the current month:

```ts
const start = '2026-11-01'
const end = '2026-11-30'

const [summary, balance, breakdown, trends, budgets] = await Promise.all([
  supabase.rpc('get_financial_summary', { p_start_date: start, p_end_date: end }),
  supabase.rpc('get_total_balance'),
  supabase.rpc('get_category_breakdown', { p_start_date: start, p_end_date: end, p_type: 'expense' }),
  supabase.rpc('get_monthly_trends', { p_months: 6 }),
  supabase.rpc('get_budget_utilization', { p_as_of: '2026-11-26' }),
])
```

`get_financial_summary` accepts `null` dates for all-time totals, and
`get_budget_utilization` measures spend up to `p_as_of` (capped at the budget's
end date) so an in-progress budget does not include future-dated rows.

## 4. Views

```ts
const { data: balances } = await supabase
  .from('account_balances')
  .select('*')
  .order('name')

const { data: progress } = await supabase
  .from('budget_progress')
  .select('*')
  .eq('is_current', true)
```

Both views run with the caller's permissions; they never contain other users'
rows.

## 5. CSV export Edge Function

```
GET  /functions/v1/export-report?start=2026-11-01&end=2026-11-30[&type=expense]
POST /functions/v1/export-report
Authorization: Bearer <access_token>
Content-Type: application/json

{ "start": "2026-11-01", "end": "2026-11-30", "type": "expense" }
```

Response: `200 text/csv; charset=utf-8` with
`Content-Disposition: attachment; filename="spendwise-transactions-<start>-to-<end>.csv"`.

Columns: `Date, Title, Type, Amount, Currency, Category, Account, Transfer Account,
Payment Method, Description, Notes`.

Errors:

| Status | Cause |
| --- | --- |
| 400 | missing/invalid dates, `start > end`, range > 366 days, invalid type |
| 401 | missing, invalid or expired token |
| 405 | method other than GET/POST/OPTIONS |
| 413 | more than 20,000 rows in range |
| 500 | profile or transaction query failed (generic message only) |

The function never uses `service_role`; it forwards the caller's token to
PostgREST, so RLS applies to the exported rows. Formula-injection escaping is
covered by unit tests.

## 6. Error handling contract

| SQLSTATE | Meaning | Frontend treatment |
| --- | --- | --- |
| `42501` | permission denied / not owner | "You do not have access to this record" |
| `23503` | referenced record in use | offer reassignment / explain |
| `23505` | duplicate (e.g. account name) | inline field error |
| `23514` | check constraint failed (including "date before the account opening date" and "different currencies in a transfer") | show validation message |
| `23P01` | overlapping budget (insert/update, or a `delete_category` reassignment) | "A budget already covers this period" |
| `22023` | invalid argument (transfer shape) | inline form error |
| `P0002` | record not found | empty/404 state |
| `PGRST116` | no rows for `.single()` | treat as not found |

RLS violations surface as either "0 rows affected" (update/delete) or `42501`
(insert), never as data leakage.

## 7. Rate limits and quotas

Supabase Free: unlimited API requests, 500 MB database, 5 GB egress,
500,000 Edge Function invocations/month, 50,000 MAU. Projects pause after one
week of inactivity. The app uses no Realtime, Storage or paid add-ons.
