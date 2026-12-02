# KharchFlow — Database Schema

Source of truth: `supabase/migrations/*.sql`. This document describes the
resulting structure.

## 1. Entity relationships

```
auth.users (Supabase)
   │ 1:1 (ON DELETE CASCADE)
   ▼
public.profiles
   ├── 1:N accounts ──────────────┐
   ├── 1:N categories             │ account_id / transfer_account_id
   ├── 1:N transactions ──────────┘
   └── 1:N budgets
                 │
                 └── category_id (accounts → transactions, categories → transactions,
                                  categories → budgets)
```

- `profiles.id` → `auth.users.id` (1:1, cascade delete).
- `accounts.user_id`, `categories.user_id`, `transactions.user_id`,
  `budgets.user_id` → `profiles.id` (cascade on user deletion).
- `transactions.account_id`, `transactions.transfer_account_id`,
  `budgets.category_id`, `transactions.category_id` use `ON DELETE NO ACTION`
  (checked at end of statement). Referenced records cannot disappear while they
  are in use, but a whole user's cascade still succeeds atomically.
- Categories are either system defaults (`user_id IS NULL`, `is_default = true`)
  or user-owned custom rows (`user_id NOT NULL`, `is_default = false`), enforced
  by a CHECK constraint.

## 2. Enums

| Type | Values |
| --- | --- |
| `account_type` | `cash`, `bank`, `digital_wallet` |
| `category_type` | `income`, `expense` |
| `transaction_type` | `income`, `expense`, `transfer` |
| `payment_method` | `cash`, `card`, `bank_transfer`, `mobile_wallet`, `other` |
| `budget_period` | `monthly`, `custom` |

## 3. Tables

### profiles

| Column | Type | Rules |
| --- | --- | --- |
| `id` | uuid PK | FK → `auth.users(id)` on delete cascade |
| `full_name` | text | ≤ 120 chars, default `''` |
| `email` | text | 3–320 chars, synced from Auth |
| `preferred_currency` | text | 3 uppercase letters, default `PKR` |
| `timezone` | text | default `Asia/Karachi` |
| `created_at`, `updated_at` | timestamptz | `updated_at` maintained by trigger |

Rows are created by `handle_new_user()` when Supabase Auth creates a user.

### accounts

| Column | Type | Rules |
| --- | --- | --- |
| `id` | uuid PK | `gen_random_uuid()` |
| `user_id` | uuid | FK → profiles, cascade |
| `name` | text | trimmed length 1–80, unique per user (case-insensitive) |
| `account_type` | `account_type` | required |
| `opening_balance` | numeric(14,2) | balance **on** `opening_date`; may be negative, ±999,999,999,999.99 |
| `opening_date` | date | default `current_date`, never in the future, never after an existing transaction (migration 008) |
| `currency` | text | ISO-style 3 uppercase letters, default `PKR`; cannot change once transactions exist |
| timestamps | timestamptz | |

### categories

| Column | Type | Rules |
| --- | --- | --- |
| `id` | uuid PK | |
| `user_id` | uuid NULL | FK → profiles, cascade; NULL only for defaults |
| `name` | text | trimmed 1–60 |
| `type` | `category_type` | |
| `color` | text | `#RRGGBB` |
| `icon` | text | Lucide icon name, 1–40 chars |
| `is_default` | boolean | defaults to false |

Unique indexes:

- one default name per type: `(type, lower(btrim(name))) where is_default`
- one custom name per user and type:
  `(user_id, type, lower(btrim(name))) where not is_default`

The 15 system categories: Food, Shopping, Transportation, Bills, Entertainment,
Health, Education, Travel, Other (expense) and Salary, Freelancing, Business,
Investments, Gifts, Other (income).

### transactions

| Column | Type | Rules |
| --- | --- | --- |
| `id` | uuid PK | |
| `user_id` | uuid | FK → profiles, cascade |
| `account_id` | uuid | FK → accounts, required, source account |
| `transfer_account_id` | uuid NULL | FK → accounts, destination for transfers |
| `category_id` | uuid NULL | FK → categories, required for income/expense |
| `title` | text | trimmed 1–140 |
| `amount` | numeric(14,2) | always positive, ≤ 999,999,999,999.99 |
| `type` | `transaction_type` | |
| `description` | text NULL | ≤ 500 |
| `payment_method` | `payment_method` NULL | |
| `transaction_date` | date | defaults to `current_date` |
| `notes` | text NULL | ≤ 2000 |
| timestamps | timestamptz | |

`transactions_shape_chk` enforces:

```
transfer  → transfer_account_id NOT NULL, ≠ account_id, category_id NULL, payment_method NULL
income/expense → transfer_account_id NULL, category_id NOT NULL
```

A transfer is **one row**, which makes the money movement atomic without a
multi-statement transaction, and keeps it out of income/expense aggregates.

### budgets

| Column | Type | Rules |
| --- | --- | --- |
| `id` | uuid PK | |
| `user_id` | uuid | FK → profiles, cascade |
| `category_id` | uuid NULL | NULL = total spending limit |
| `name` | text | trimmed 1–80 |
| `amount` | numeric(14,2) | > 0 |
| `period` | `budget_period` | `monthly` or `custom` |
| `start_date`, `end_date` | date | `end_date >= start_date` |
| `budget_scope_key` | uuid generated | `coalesce(category_id, zero-uuid)` |
| timestamps | timestamptz | |

Constraints:

- `budgets_monthly_alignment_chk`: a monthly budget must start on the 1st and
  end on the last day of the same month.
- `budgets_no_overlap_excl`: GiST exclusion on
  `(user_id, budget_scope_key, daterange(start_date, end_date, '[]'))`, so two
  budgets for the same scope can never overlap, including under concurrency.
  Adjacent ranges (`…-03-31` then `04-01-…`) are allowed; identical, partial and
  total-budget (`category_id IS NULL`) overlaps are not.
- Reassigning a budget during `delete_category` is pre-checked against the same
  rule, so the failure is a clear `23P01` instead of a raw constraint error.

## 4. Views

Views are `security_invoker = true`, so caller RLS applies.

### account_balances

`account_id, user_id, name, account_type, currency, opening_balance, opening_date,
current_balance, income_total, expense_total, transfer_in_total,
transfer_out_total, transaction_count, created_at, updated_at`

`current_balance = opening_balance + movements dated on or after opening_date`,
where income adds, expenses subtract, transfers subtract from the source and add
to the destination. Movements before the opening date are excluded, so the
opening balance can never be counted twice, and a transfer never touches the
income/expense totals.

### budget_progress

`budget_id, user_id, name, category_id, category_name, category_color,
category_icon, amount, period, start_date, end_date, spent, remaining,
usage_percentage, is_overspent, is_current, created_at, updated_at`

### Money precision in derived values

Stored money (`accounts.opening_balance`, `transactions.amount`,
`budgets.amount`) is `numeric(14,2)` and capped at ±999,999,999,999.99 per row.
Derived money (`current_balance`, the movement totals, `spent`, `remaining`) and
every analytics total are unconstrained `numeric` (migration 010). They are sums
of many individually valid rows, so casting them back to the single-row typmod
would raise `22003 numeric field overflow` — e.g. an opening balance of
999,999,999,999.99 plus one income of 999,999,999,999.99. Unconstrained `numeric`
is exact decimal (never floating point) and keeps the two-decimal scale of its
inputs, so precision is unchanged while aggregates can exceed one row's limit.

## 5. Functions

| Function | Returns | Purpose |
| --- | --- | --- |
| `get_financial_summary(start?, end?)` | one row | income, expenses, net, savings rate, counts (exact `numeric`, not narrowed) |
| `get_total_balance()` | numeric | sum of every account's current balance (not narrowed to `numeric(14,2)`) |
| `get_category_breakdown(start, end, type)` | rows | per-category totals and share |
| `get_top_spending_categories(start, end, limit)` | rows | breakdown ordered by spend, limited |
| `get_monthly_trends(months)` | rows | dense monthly income/expense/net series |
| `get_budget_utilization(as_of?)` | rows | budget progress measured up to a date |
| `create_transfer(from, to, amount, ...)` | transaction row | validated atomic transfer |
| `delete_category(category_id, reassign_to?)` | reassignment counts | safe category deletion |
| `delete_own_account()` | void | erases the caller's data and auth user |
| `validate_account_consistency()` (trigger) | trigger | rejects future opening dates, opening dates after a transaction, and currency changes on accounts with history |
| `validate_transaction_consistency()` (trigger) | trigger | ownership, category shape, opening-date bounds and same-currency transfers |
| `is_owned_account(uuid)`, `is_category_usable(uuid)` | boolean | RLS helpers |

All are `SECURITY INVOKER` and analytics additionally filter
`user_id = auth.uid()`, with one exception: `delete_own_account()` is
`SECURITY DEFINER` because deleting from `auth.users` needs rights the browser
role does not have. It takes **no arguments** — the target is always
`auth.uid()` — sets `search_path = ''`, is revoked from `PUBLIC` and `anon` and
granted only to `authenticated`. It deletes transactions, budgets, accounts and
custom categories in that order (the FKs to accounts/categories are
`ON DELETE NO ACTION`), then deletes the `auth.users` row, which cascades to
`profiles`, identities, sessions and refresh tokens.

`delete_category` moves the category's transactions and budgets to the
replacement in the same transaction and then deletes the row. If moving a budget
would overlap a budget the target category already has for that period, the call
fails with SQLSTATE `23P01` and a readable message **before** any write, and the
whole function rolls back — the category is never left half-migrated.

## 6. Triggers

| Trigger | Table | Effect |
| --- | --- | --- |
| `on_auth_user_created` | `auth.users` | inserts the profile row |
| `on_auth_user_email_updated` | `auth.users` | mirrors email into profiles |
| `*_set_updated_at` | all five tables | maintains `updated_at` |
| `transactions_validate_consistency` | transactions | account/category ownership, category type match |
| `budgets_validate_consistency` | budgets | expense category only, ownership |
| `categories_prevent_type_change` | categories | blocks type changes while referenced |

## 7. Indexes

`account_balances` and `budget_progress` rely on:

- `accounts(user_id)` and the per-user name unique index
- `transactions(user_id, transaction_date desc, created_at desc)`
- `transactions(user_id, type, transaction_date desc)`
- `transactions(account_id, transaction_date desc)`
- `transactions(transfer_account_id, transaction_date desc)`
- `transactions(user_id, category_id, transaction_date desc)`
- `budgets(user_id)`, `budgets(category_id)`, `budgets(user_id, start_date, end_date)`
- `categories(user_id)`, partial index on default categories by type

## 8. Migration commands

```bash
npx supabase link --project-ref <ref>   # once
npx supabase db push                    # apply pending migrations (review first)
npx supabase migration list             # local vs remote
npx supabase db lint --linked           # plpgsql/security lint
```
