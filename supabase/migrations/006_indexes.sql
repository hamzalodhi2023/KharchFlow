-- =============================================================================
-- 006_indexes.sql
-- Secondary indexes for the access patterns used by the app and analytics:
--   * list transactions for a user ordered by date
--   * filter by type / account / category
--   * resolve budget spend for a date range
-- =============================================================================

create index if not exists accounts_user_id_idx
  on public.accounts (user_id);

create index if not exists categories_user_id_idx
  on public.categories (user_id);

create index if not exists categories_default_type_idx
  on public.categories (type)
  where is_default;

create index if not exists transactions_user_date_idx
  on public.transactions (user_id, transaction_date desc, created_at desc);

create index if not exists transactions_user_type_date_idx
  on public.transactions (user_id, type, transaction_date desc);

create index if not exists transactions_account_date_idx
  on public.transactions (account_id, transaction_date desc);

create index if not exists transactions_transfer_account_idx
  on public.transactions (transfer_account_id, transaction_date desc)
  where transfer_account_id is not null;

create index if not exists transactions_user_category_date_idx
  on public.transactions (user_id, category_id, transaction_date desc);

create index if not exists budgets_user_id_idx
  on public.budgets (user_id);

create index if not exists budgets_category_id_idx
  on public.budgets (category_id);

create index if not exists budgets_user_dates_idx
  on public.budgets (user_id, start_date, end_date);
