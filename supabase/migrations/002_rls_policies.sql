-- =============================================================================
-- 002_rls_policies.sql
-- Row Level Security. This is the authoritative access-control layer: the
-- browser never supplies a trusted user id, every policy derives ownership
-- from auth.uid().
--
-- Helper functions are SECURITY INVOKER on purpose: they are evaluated with the
-- caller's privileges, so RLS on the referenced tables still applies.
-- =============================================================================

set search_path = public, extensions;

-- -----------------------------------------------------------------------------
-- Ownership helpers (used by policies below)
-- -----------------------------------------------------------------------------

create or replace function public.is_owned_account(p_account_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1
    from public.accounts a
    where a.id = p_account_id
      and a.user_id = auth.uid()
  );
$$;

comment on function public.is_owned_account(uuid) is
  'True when the account belongs to the authenticated user. Used by RLS policies.';

create or replace function public.is_category_usable(p_category_id uuid)
returns boolean
language sql
stable
security invoker
set search_path = ''
as $$
  select exists (
    select 1
    from public.categories c
    where c.id = p_category_id
      and (c.is_default or c.user_id = auth.uid())
  );
$$;

comment on function public.is_category_usable(uuid) is
  'True when the category is a system default or owned by the authenticated user.';

-- -----------------------------------------------------------------------------
-- Enable RLS on every user-owned table
-- -----------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.accounts enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.budgets enable row level security;

-- -----------------------------------------------------------------------------
-- profiles
-- -----------------------------------------------------------------------------

create policy profiles_select_own
  on public.profiles for select
  to authenticated
  using (id = (select auth.uid()));

create policy profiles_insert_own
  on public.profiles for insert
  to authenticated
  with check (id = (select auth.uid()));

create policy profiles_update_own
  on public.profiles for update
  to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- No delete policy: profiles disappear only through auth.users deletion
-- (service role / Admin API).

-- -----------------------------------------------------------------------------
-- accounts
-- -----------------------------------------------------------------------------

create policy accounts_select_own
  on public.accounts for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy accounts_insert_own
  on public.accounts for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy accounts_update_own
  on public.accounts for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy accounts_delete_own
  on public.accounts for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- categories
-- System defaults are readable by every authenticated user and never writable
-- through the API; custom categories belong exclusively to their owner.
-- -----------------------------------------------------------------------------

create policy categories_select_visible
  on public.categories for select
  to authenticated
  using (is_default or user_id = (select auth.uid()));

create policy categories_insert_own_custom
  on public.categories for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and not is_default
  );

create policy categories_update_own_custom
  on public.categories for update
  to authenticated
  using (user_id = (select auth.uid()) and not is_default)
  with check (user_id = (select auth.uid()) and not is_default);

create policy categories_delete_own_custom
  on public.categories for delete
  to authenticated
  using (user_id = (select auth.uid()) and not is_default);

-- -----------------------------------------------------------------------------
-- transactions
-- Related-record ownership is validated in the policy itself, so a user can
-- never attach a transaction to another user's account or custom category.
-- -----------------------------------------------------------------------------

create policy transactions_select_own
  on public.transactions for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy transactions_insert_own
  on public.transactions for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and public.is_owned_account(account_id)
    and (transfer_account_id is null or public.is_owned_account(transfer_account_id))
    and (category_id is null or public.is_category_usable(category_id))
  );

create policy transactions_update_own
  on public.transactions for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and public.is_owned_account(account_id)
    and (transfer_account_id is null or public.is_owned_account(transfer_account_id))
    and (category_id is null or public.is_category_usable(category_id))
  );

create policy transactions_delete_own
  on public.transactions for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- budgets
-- -----------------------------------------------------------------------------

create policy budgets_select_own
  on public.budgets for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy budgets_insert_own
  on public.budgets for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and (category_id is null or public.is_category_usable(category_id))
  );

create policy budgets_update_own
  on public.budgets for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (category_id is null or public.is_category_usable(category_id))
  );

create policy budgets_delete_own
  on public.budgets for delete
  to authenticated
  using (user_id = (select auth.uid()));

-- -----------------------------------------------------------------------------
-- Privileges
-- Schema is not public: only signed-in users get table access, and RLS then
-- narrows every statement to owned rows.
-- -----------------------------------------------------------------------------

revoke all on table public.profiles from anon;
revoke all on table public.accounts from anon;
revoke all on table public.categories from anon;
revoke all on table public.transactions from anon;
revoke all on table public.budgets from anon;

-- Supabase's default privileges include TRUNCATE on new public tables, and
-- TRUNCATE is not filtered by RLS. Remove everything beyond the DML the app
-- actually needs before granting it back.
revoke truncate, references, trigger
  on table public.profiles, public.accounts, public.categories, public.transactions, public.budgets
  from anon, authenticated;

grant select, insert, update, delete
  on table public.profiles, public.accounts, public.categories, public.transactions, public.budgets
  to authenticated;

grant all
  on table public.profiles, public.accounts, public.categories, public.transactions, public.budgets
  to service_role;

revoke all on function public.is_owned_account(uuid) from public, anon;
revoke all on function public.is_category_usable(uuid) from public, anon;
grant execute on function public.is_owned_account(uuid) to authenticated, service_role;
grant execute on function public.is_category_usable(uuid) to authenticated, service_role;
