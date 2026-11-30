-- =============================================================================
-- 008_account_opening_date.sql
-- Historical records and opening balances.
--
-- Problem this fixes
--   An account added today could not hold a transaction dated before today, and
--   the balance view counted every transaction ever recorded. There was no way
--   to say "this account already had Rs 40,000 on 10 November".
--
-- Model
--   accounts.opening_date = the calendar date the opening balance belongs to.
--   accounts.opening_balance = the account's real balance ON that date.
--   current_balance = opening_balance + every movement dated on/after it.
--   A transaction before the opening date is rejected by a trigger, not only by
--   the browser, so no write path can create an impossible balance.
--
-- Backfill
--   Existing accounts are given the date of their earliest recorded movement
--   (capped at today). That keeps today's computed balance identical to before
--   the migration instead of silently hiding older rows.
-- =============================================================================

set search_path = public, extensions;

-- -----------------------------------------------------------------------------
-- Column, backfill, constraints
-- -----------------------------------------------------------------------------

alter table public.accounts
  add column if not exists opening_date date;

update public.accounts a
set opening_date = coalesce(
  least(
    current_date,
    (
      select min(t.transaction_date)
      from public.transactions t
      where t.account_id = a.id or t.transfer_account_id = a.id
    )
  ),
  current_date
)
where a.opening_date is null;

alter table public.accounts
  alter column opening_date set default current_date;

alter table public.accounts
  alter column opening_date set not null;

comment on column public.accounts.opening_date is
  'Calendar date the opening_balance refers to. Transactions dated before it are rejected.';
comment on column public.accounts.opening_balance is
  'The account balance on opening_date. Never a cached current total.';

create index if not exists accounts_user_opening_date_idx
  on public.accounts (user_id, opening_date);

-- -----------------------------------------------------------------------------
-- Account-level integrity
--   * the opening date cannot be in the future
--   * it cannot be moved past an existing transaction
--   * the currency cannot change once money has moved through the account
-- These run for every write path (API, service role, SQL).
-- -----------------------------------------------------------------------------

create or replace function public.validate_account_consistency()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_earliest date;
begin
  if new.opening_date > current_date then
    raise exception 'Account opening date cannot be in the future'
      using errcode = '23514';
  end if;

  if tg_op = 'UPDATE' then
    if new.currency is distinct from old.currency
       and exists (
         select 1
         from public.transactions t
         where t.account_id = new.id or t.transfer_account_id = new.id
       ) then
      raise exception 'Account currency cannot change after transactions are recorded'
        using errcode = '23514';
    end if;
  end if;

  select min(t.transaction_date) into v_earliest
  from public.transactions t
  where t.account_id = new.id or t.transfer_account_id = new.id;

  if v_earliest is not null and v_earliest < new.opening_date then
    raise exception
      'Account opening date (%) cannot be later than its earliest transaction (%)',
      new.opening_date, v_earliest
      using errcode = '23514',
            hint = 'Delete or move the earlier transaction first, or choose an earlier opening date.';
  end if;

  return new;
end;
$$;

comment on function public.validate_account_consistency() is
  'Rejects future opening dates, opening dates after an existing transaction, and currency changes on accounts with history.';

drop trigger if exists accounts_validate_consistency on public.accounts;
create trigger accounts_validate_consistency
  before insert or update on public.accounts
  for each row execute function public.validate_account_consistency();

-- -----------------------------------------------------------------------------
-- Transaction integrity, extended with the opening-date and currency rules.
-- The original checks from 004 are preserved verbatim.
-- -----------------------------------------------------------------------------

create or replace function public.validate_transaction_consistency()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_category_type public.category_type;
  v_category_owner uuid;
  v_category_is_default boolean;
  v_opening_date date;
  v_currency text;
  v_destination_opening date;
  v_destination_currency text;
begin
  if not exists (
    select 1 from public.accounts a
    where a.id = new.account_id and a.user_id = new.user_id
  ) then
    raise exception 'Account does not belong to this user' using errcode = '42501';
  end if;

  select a.opening_date, a.currency
  into v_opening_date, v_currency
  from public.accounts a
  where a.id = new.account_id;

  if v_opening_date is not null and new.transaction_date < v_opening_date then
    raise exception
      'Transaction date (%) is before the account opening date (%)',
      new.transaction_date, v_opening_date
      using errcode = '23514',
            hint = 'Edit the account opening date first if this record belongs to the account''s history.';
  end if;

  if new.transfer_account_id is not null then
    select a.opening_date, a.currency
    into v_destination_opening, v_destination_currency
    from public.accounts a
    where a.id = new.transfer_account_id and a.user_id = new.user_id;

    if v_destination_opening is null then
      raise exception 'Transfer destination account does not belong to this user'
        using errcode = '42501';
    end if;

    if new.transaction_date < v_destination_opening then
      raise exception
        'Transfer date (%) is before the destination account opening date (%)',
        new.transaction_date, v_destination_opening
        using errcode = '23514';
    end if;

    if v_destination_currency is distinct from v_currency then
      raise exception 'Transfers require both accounts to use the same currency'
        using errcode = '23514',
              hint = 'Move money out of one account and into the other separately, or use one currency.';
    end if;
  end if;

  if new.category_id is not null then
    select c.type, c.user_id, c.is_default
    into v_category_type, v_category_owner, v_category_is_default
    from public.categories c
    where c.id = new.category_id;

    if v_category_type is null then
      raise exception 'Category not found' using errcode = 'P0002';
    end if;

    if not v_category_is_default and v_category_owner <> new.user_id then
      raise exception 'Category is not available to this user' using errcode = '42501';
    end if;

    if new.type = 'transfer' then
      raise exception 'Transfers cannot have a category' using errcode = '22023';
    end if;

    if v_category_type::text <> new.type::text then
      raise exception 'Category type % does not match transaction type %',
        v_category_type, new.type
        using errcode = '22023';
    end if;
  end if;

  return new;
end;
$$;

comment on function public.validate_transaction_consistency() is
  'Ownership, category-shape, opening-date and transfer-currency checks for every transaction write.';

-- -----------------------------------------------------------------------------
-- Balance view
--   Movements before opening_date are excluded, so opening_balance is the true
--   balance on that date and is never counted twice. Transfers continue to move
--   money without touching income/expense totals.
-- -----------------------------------------------------------------------------

-- opening_date is inserted before the existing derived columns, and PostgreSQL
-- cannot change a view's column order in place. Dropping the data-free view
-- first keeps a fresh `supabase db reset` from aborting here; an already
-- migrated database is unaffected because this migration does not run twice.
drop view if exists public.account_balances;

create view public.account_balances
with (security_invoker = true)
as
select
  a.id as account_id,
  a.user_id,
  a.name,
  a.account_type,
  a.currency,
  a.opening_balance,
  a.opening_date,
  (a.opening_balance + coalesce(m.movement, 0))::numeric(14, 2) as current_balance,
  coalesce(m.income_total, 0)::numeric(14, 2) as income_total,
  coalesce(m.expense_total, 0)::numeric(14, 2) as expense_total,
  coalesce(m.transfer_in_total, 0)::numeric(14, 2) as transfer_in_total,
  coalesce(m.transfer_out_total, 0)::numeric(14, 2) as transfer_out_total,
  coalesce(m.transaction_count, 0)::bigint as transaction_count,
  a.created_at,
  a.updated_at
from public.accounts a
left join lateral (
  select
    sum(
      case
        when t.type = 'income' and t.account_id = a.id then t.amount
        when t.type = 'expense' and t.account_id = a.id then -t.amount
        when t.type = 'transfer' and t.account_id = a.id then -t.amount
        when t.type = 'transfer' and t.transfer_account_id = a.id then t.amount
        else 0
      end
    ) as movement,
    sum(case when t.type = 'income' and t.account_id = a.id then t.amount else 0 end) as income_total,
    sum(case when t.type = 'expense' and t.account_id = a.id then t.amount else 0 end) as expense_total,
    sum(case when t.type = 'transfer' and t.transfer_account_id = a.id then t.amount else 0 end) as transfer_in_total,
    sum(case when t.type = 'transfer' and t.account_id = a.id then t.amount else 0 end) as transfer_out_total,
    count(*) as transaction_count
  from public.transactions t
  where (t.account_id = a.id or t.transfer_account_id = a.id)
    and t.transaction_date >= a.opening_date
) m on true;

comment on view public.account_balances is
  'Per-account opening balance and date, movement totals on/after the opening date, and computed current balance.';

revoke all on public.account_balances from anon;
grant select on public.account_balances to authenticated, service_role;
