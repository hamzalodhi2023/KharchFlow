-- =============================================================================
-- 010_derived_money_precision.sql
-- Fix: "numeric field overflow" while loading the dashboard.
--
-- Root cause
--   Stored money is NUMERIC(14,2): opening_balance, transactions.amount and
--   budgets.amount each hold at most 999,999,999,999.99 and are guarded by
--   column typmods plus check constraints. Every row is therefore valid.
--
--   The derived objects then cast their AGGREGATES back to the same
--   single-row typmod, e.g.
--     (a.opening_balance + coalesce(m.movement, 0))::numeric(14, 2)
--     coalesce(sum(current_balance), 0)::numeric(14, 2)
--     total_income::numeric(14, 2)
--   A sum of valid rows is not itself a valid single row:
--     opening 999,999,999,999.99 + income 999,999,999,999.99
--       = 1,999,999,999,998.98  -> numeric field overflow
--   Two valid 999,999,999,999.99 incomes in one month overflow
--   get_financial_summary the same way, and the sum of two valid account
--   balances overflows get_total_balance. That is exactly the dashboard's
--   failure: account_balances, get_total_balance and get_financial_summary all
--   raise 22003 (numeric_value_out_of_range), so the page shows
--   "Could not load your dashboard - numeric field overflow".
--
-- Fix
--   Stored columns keep NUMERIC(14,2) and their limits: the amount a user can
--   record and the precision of financial data are unchanged. Only derived,
--   aggregated values move to unconstrained NUMERIC (exact decimal, scale 2 is
--   preserved by summing scale-2 inputs). Unconstrained NUMERIC holds up to
--   131072 digits, so aggregates of any realistic number of rows fit, while
--   remaining exact - never floating point.
--
-- Safety
--   No table or column is altered, no row is rewritten, nothing is dropped that
--   holds data. The two views must be recreated because PostgreSQL cannot
--   change a view column's type in place; a view holds no data. No function
--   signature changes.
-- =============================================================================

set search_path = public, extensions;

-- -----------------------------------------------------------------------------
-- Drop dependants before the views are recreated. get_total_balance reads
-- account_balances, so it is dropped first and recreated below with the same
-- signature.
-- -----------------------------------------------------------------------------

drop function if exists public.get_total_balance();
drop view if exists public.budget_progress;
drop view if exists public.account_balances;

-- -----------------------------------------------------------------------------
-- account_balances
-- Balance rule unchanged: opening_balance + movements on/after opening_date.
-- Derived money columns are plain NUMERIC (exact, scale 2), not NUMERIC(14,2).
-- -----------------------------------------------------------------------------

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
  (a.opening_balance + coalesce(m.movement, 0))::numeric as current_balance,
  coalesce(m.income_total, 0)::numeric as income_total,
  coalesce(m.expense_total, 0)::numeric as expense_total,
  coalesce(m.transfer_in_total, 0)::numeric as transfer_in_total,
  coalesce(m.transfer_out_total, 0)::numeric as transfer_out_total,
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
  'Per-account opening balance and date, movement totals on/after the opening date, and computed current balance. Aggregates use exact unconstrained NUMERIC so sums of valid rows never overflow.';

revoke all on public.account_balances from anon;
grant select on public.account_balances to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- budget_progress
-- Spend, remaining and usage are derived; remaining is a difference of two
-- derived values, so it must not be narrowed to the single-row typmod either.
-- -----------------------------------------------------------------------------

create view public.budget_progress
with (security_invoker = true)
as
select
  b.id as budget_id,
  b.user_id,
  b.name,
  b.category_id,
  c.name as category_name,
  c.color as category_color,
  c.icon as category_icon,
  b.amount,
  b.period,
  b.start_date,
  b.end_date,
  coalesce(s.spent, 0)::numeric as spent,
  (b.amount - coalesce(s.spent, 0))::numeric as remaining,
  round(((coalesce(s.spent, 0) / b.amount) * 100)::numeric, 2) as usage_percentage,
  (coalesce(s.spent, 0) > b.amount) as is_overspent,
  (current_date between b.start_date and b.end_date) as is_current,
  b.created_at,
  b.updated_at
from public.budgets b
left join public.categories c on c.id = b.category_id
left join lateral (
  select sum(t.amount) as spent
  from public.transactions t
  where t.user_id = b.user_id
    and t.type = 'expense'
    and t.transaction_date between b.start_date and b.end_date
    and (b.category_id is null or t.category_id = b.category_id)
) s on true;

comment on view public.budget_progress is
  'Budget amount, derived spend, remaining amount, usage percentage and overspend flag. Spend and remaining are exact unconstrained NUMERIC.';

revoke all on public.budget_progress from anon;
grant select on public.budget_progress to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- get_total_balance()
-- The total is a sum over accounts, so it is not bounded by one account's cap.
-- -----------------------------------------------------------------------------

create function public.get_total_balance()
returns numeric
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(sum(current_balance), 0)::numeric
  from public.account_balances;
$$;

comment on function public.get_total_balance() is
  'Sum of every account''s computed current balance (all records), as exact unconstrained NUMERIC.';

revoke all on function public.get_total_balance() from public, anon;
grant execute on function public.get_total_balance() to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- get_financial_summary(start_date, end_date)
-- Monthly totals are sums of many valid rows; only the return types stay
-- numeric, the narrowed casts are removed.
-- -----------------------------------------------------------------------------

create or replace function public.get_financial_summary(
  p_start_date date default null,
  p_end_date date default null
)
returns table (
  total_income numeric,
  total_expenses numeric,
  net_savings numeric,
  savings_rate numeric,
  transaction_count bigint,
  income_count bigint,
  expense_count bigint
)
language sql
stable
security invoker
set search_path = public
as $$
  with filtered as (
    select t.type, t.amount
    from public.transactions t
    where t.user_id = auth.uid()
      and (p_start_date is null or t.transaction_date >= p_start_date)
      and (p_end_date is null or t.transaction_date <= p_end_date)
      and t.type in ('income', 'expense')
  ),
  totals as (
    select
      coalesce(sum(amount) filter (where type = 'income'), 0) as total_income,
      coalesce(sum(amount) filter (where type = 'expense'), 0) as total_expenses,
      count(*) as transaction_count,
      count(*) filter (where type = 'income') as income_count,
      count(*) filter (where type = 'expense') as expense_count
    from filtered
  )
  select
    total_income::numeric,
    total_expenses::numeric,
    (total_income - total_expenses)::numeric,
    case
      when total_income > 0
        then round((((total_income - total_expenses) / total_income) * 100)::numeric, 2)
      else 0::numeric
    end,
    transaction_count,
    income_count,
    expense_count
  from totals;
$$;

comment on function public.get_financial_summary(date, date) is
  'Income, expenses, net savings and savings rate for the caller within an optional date range, as exact unconstrained NUMERIC. Transfers are ignored.';

revoke all on function public.get_financial_summary(date, date) from public, anon;
grant execute on function public.get_financial_summary(date, date) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- get_category_breakdown(start_date, end_date, type)
-- A category total aggregates rows, so it is not capped by a single amount.
-- -----------------------------------------------------------------------------

create or replace function public.get_category_breakdown(
  p_start_date date,
  p_end_date date,
  p_type public.category_type default 'expense'
)
returns table (
  category_id uuid,
  category_name text,
  category_color text,
  category_icon text,
  total numeric,
  transaction_count bigint,
  share_percentage numeric
)
language sql
stable
security invoker
set search_path = public
as $$
  with filtered as (
    select
      t.category_id,
      sum(t.amount) as total,
      count(*) as transaction_count
    from public.transactions t
    where t.user_id = auth.uid()
      and t.type::text = p_type::text
      and t.transaction_date >= p_start_date
      and t.transaction_date <= p_end_date
    group by t.category_id
  ),
  grand as (
    select coalesce(sum(total), 0) as overall from filtered
  )
  select
    f.category_id,
    coalesce(c.name, 'Uncategorized') as category_name,
    coalesce(c.color, '#64748B') as category_color,
    coalesce(c.icon, 'circle') as category_icon,
    f.total::numeric as total,
    f.transaction_count,
    case
      when g.overall > 0
        then round(((f.total / g.overall) * 100)::numeric, 2)
      else 0::numeric
    end as share_percentage
  from filtered f
  left join public.categories c on c.id = f.category_id
  cross join grand g
  order by f.total desc;
$$;

comment on function public.get_category_breakdown(date, date, public.category_type) is
  'Per-category totals and share of spend (or income) for the caller within a date range, as exact unconstrained NUMERIC.';

revoke all on function public.get_category_breakdown(date, date, public.category_type) from public, anon;
grant execute on function public.get_category_breakdown(date, date, public.category_type) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- get_monthly_trends(months)
-- -----------------------------------------------------------------------------

create or replace function public.get_monthly_trends(p_months integer default 6)
returns table (
  month_start date,
  month_label text,
  income numeric,
  expenses numeric,
  net numeric
)
language sql
stable
security invoker
set search_path = public
as $$
  with span as (
    select
      greatest(coalesce(p_months, 6), 1) as months,
      date_trunc('month', current_date)::date as current_month
  ),
  months as (
    select generate_series(
      (select current_month from span)::timestamp
        - make_interval(months => (select months from span) - 1),
      (select current_month from span)::timestamp,
      interval '1 month'
    )::date as month_start
  ),
  totals as (
    select
      date_trunc('month', t.transaction_date)::date as month_start,
      coalesce(sum(t.amount) filter (where t.type = 'income'), 0) as income,
      coalesce(sum(t.amount) filter (where t.type = 'expense'), 0) as expenses
    from public.transactions t
    where t.user_id = auth.uid()
      and t.transaction_date >= (
        select (current_month - make_interval(months => months - 1))
        from span
      )
    group by 1
  )
  select
    m.month_start,
    to_char(m.month_start, 'Mon YYYY') as month_label,
    coalesce(t.income, 0)::numeric as income,
    coalesce(t.expenses, 0)::numeric as expenses,
    (coalesce(t.income, 0) - coalesce(t.expenses, 0))::numeric as net
  from months m
  left join totals t using (month_start)
  order by m.month_start;
$$;

comment on function public.get_monthly_trends(integer) is
  'Dense monthly income/expense/net series ending with the current month, as exact unconstrained NUMERIC.';

revoke all on function public.get_monthly_trends(integer) from public, anon;
grant execute on function public.get_monthly_trends(integer) to authenticated, service_role;

-- -----------------------------------------------------------------------------
-- get_budget_utilization(as_of)
-- -----------------------------------------------------------------------------

create or replace function public.get_budget_utilization(p_as_of date default current_date)
returns table (
  budget_id uuid,
  name text,
  category_id uuid,
  category_name text,
  category_color text,
  category_icon text,
  amount numeric,
  period public.budget_period,
  start_date date,
  end_date date,
  spent numeric,
  remaining numeric,
  usage_percentage numeric,
  is_overspent boolean,
  is_current boolean
)
language sql
stable
security invoker
set search_path = public
as $$
  select
    b.id,
    b.name,
    b.category_id,
    c.name,
    c.color,
    c.icon,
    b.amount,
    b.period,
    b.start_date,
    b.end_date,
    coalesce(s.spent, 0)::numeric,
    (b.amount - coalesce(s.spent, 0))::numeric,
    round(((coalesce(s.spent, 0) / b.amount) * 100)::numeric, 2),
    coalesce(s.spent, 0) > b.amount,
    (current_date between b.start_date and b.end_date)
  from public.budgets b
  left join public.categories c on c.id = b.category_id
  left join lateral (
    select sum(t.amount) as spent
    from public.transactions t
    where t.user_id = b.user_id
      and t.type = 'expense'
      and t.transaction_date between b.start_date and least(b.end_date, coalesce(p_as_of, current_date))
      and (b.category_id is null or t.category_id = b.category_id)
  ) s on true
  where b.user_id = auth.uid()
  order by b.start_date desc, b.name;
$$;

comment on function public.get_budget_utilization(date) is
  'Budget spend up to as_of with remaining and usage, as exact unconstrained NUMERIC.';

revoke all on function public.get_budget_utilization(date) from public, anon;
grant execute on function public.get_budget_utilization(date) to authenticated, service_role;
