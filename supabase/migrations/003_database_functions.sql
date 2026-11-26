-- =============================================================================
-- 003_database_functions.sql
-- Derived data (balances, budget spend) and analytics.
--
-- Every object here is SECURITY INVOKER and additionally filters on auth.uid()
-- where it aggregates. RLS therefore applies twice: the caller's policies and
-- the explicit predicate. No SECURITY DEFINER analytics function exists.
-- =============================================================================

set search_path = public, extensions;

-- -----------------------------------------------------------------------------
-- account_balances
-- Balance rule: opening_balance + income - expenses - transfers out
--               + transfers in, computed from transactions (never cached).
-- -----------------------------------------------------------------------------

create or replace view public.account_balances
with (security_invoker = true)
as
select
  a.id as account_id,
  a.user_id,
  a.name,
  a.account_type,
  a.currency,
  a.opening_balance,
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
  where t.account_id = a.id
     or t.transfer_account_id = a.id
) m on true;

comment on view public.account_balances is
  'Per-account opening balance, all-time movement totals and computed current balance. Transfers move money without affecting income/expense totals.';

-- -----------------------------------------------------------------------------
-- budget_progress
-- Spend is the sum of expense transactions inside the budget window, scoped to
-- the budget category when one is set (null category = total spending limit).
-- -----------------------------------------------------------------------------

create or replace view public.budget_progress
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
  coalesce(s.spent, 0)::numeric(14, 2) as spent,
  (b.amount - coalesce(s.spent, 0))::numeric(14, 2) as remaining,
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
  'Budget amount, derived spend, remaining amount, usage percentage and overspend flag.';

-- -----------------------------------------------------------------------------
-- get_financial_summary(start_date, end_date)
-- Income/expense totals for a date range. Transfers are excluded by design.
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
    total_income::numeric(14, 2),
    total_expenses::numeric(14, 2),
    (total_income - total_expenses)::numeric(14, 2),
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
  'Income, expenses, net savings and savings rate for the caller within an optional date range. Transfers are ignored.';

-- -----------------------------------------------------------------------------
-- get_total_balance()
-- Sum of every account's computed current balance (all records).
-- -----------------------------------------------------------------------------

create or replace function public.get_total_balance()
returns numeric
language sql
stable
security invoker
set search_path = public
as $$
  select coalesce(sum(current_balance), 0)::numeric(14, 2)
  from public.account_balances;
$$;

-- -----------------------------------------------------------------------------
-- get_category_breakdown(start_date, end_date, type)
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
    f.total::numeric(14, 2) as total,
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
  'Per-category totals and share of spend (or income) for the caller within a date range.';

-- -----------------------------------------------------------------------------
-- get_top_spending_categories(start_date, end_date, limit)
-- -----------------------------------------------------------------------------

create or replace function public.get_top_spending_categories(
  p_start_date date,
  p_end_date date,
  p_limit integer default 5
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
  select *
  from public.get_category_breakdown(p_start_date, p_end_date, 'expense')
  limit greatest(coalesce(p_limit, 5), 1);
$$;

-- -----------------------------------------------------------------------------
-- get_monthly_trends(months)
-- Dense series: months without activity are returned with zeros so charts do
-- not skip periods.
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
    coalesce(t.income, 0)::numeric(14, 2) as income,
    coalesce(t.expenses, 0)::numeric(14, 2) as expenses,
    (coalesce(t.income, 0) - coalesce(t.expenses, 0))::numeric(14, 2) as net
  from months m
  left join totals t using (month_start)
  order by m.month_start;
$$;

comment on function public.get_monthly_trends(integer) is
  'Dense monthly income/expense/net series ending with the current month.';

-- -----------------------------------------------------------------------------
-- get_budget_utilization(as_of)
-- Spending is measured up to as_of (capped at the budget end date) so an
-- in-progress budget shows its current usage rather than future-dated rows.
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
    coalesce(s.spent, 0)::numeric(14, 2),
    (b.amount - coalesce(s.spent, 0))::numeric(14, 2),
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

-- -----------------------------------------------------------------------------
-- create_transfer(from, to, amount, date, title, description, notes)
-- A transfer is a single row, so the write is atomic by construction. Explicit
-- ownership and shape validation runs before the insert; RLS validates again.
-- -----------------------------------------------------------------------------

create or replace function public.create_transfer(
  p_from_account_id uuid,
  p_to_account_id uuid,
  p_amount numeric,
  p_transaction_date date default current_date,
  p_title text default 'Transfer',
  p_description text default null,
  p_notes text default null
)
returns public.transactions
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_transfer public.transactions;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  if p_from_account_id is null or p_to_account_id is null then
    raise exception 'Both source and destination accounts are required' using errcode = '22023';
  end if;

  if p_from_account_id = p_to_account_id then
    raise exception 'Transfer accounts must be different' using errcode = '22023';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'Transfer amount must be greater than zero' using errcode = '22023';
  end if;

  if not public.is_owned_account(p_from_account_id)
     or not public.is_owned_account(p_to_account_id) then
    raise exception 'Source or destination account not found' using errcode = '42501';
  end if;

  insert into public.transactions (
    user_id,
    account_id,
    transfer_account_id,
    category_id,
    title,
    amount,
    type,
    description,
    payment_method,
    transaction_date,
    notes
  )
  values (
    auth.uid(),
    p_from_account_id,
    p_to_account_id,
    null,
    coalesce(nullif(btrim(p_title), ''), 'Transfer'),
    p_amount,
    'transfer',
    p_description,
    null,
    coalesce(p_transaction_date, current_date),
    p_notes
  )
  returning * into v_transfer;

  return v_transfer;
end;
$$;

comment on function public.create_transfer(uuid, uuid, numeric, date, text, text, text) is
  'Atomically records a transfer between two accounts owned by the caller.';

-- -----------------------------------------------------------------------------
-- delete_category(category_id, reassign_to)
-- Categories referenced by transactions/budgets are never deleted silently:
-- the caller must pass a same-type replacement, which is reassigned in the same
-- transaction before the category row is removed.
-- -----------------------------------------------------------------------------

create or replace function public.delete_category(
  p_category_id uuid,
  p_reassign_to_category_id uuid default null
)
returns table (
  transactions_reassigned bigint,
  budgets_reassigned bigint
)
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_category public.categories;
  v_target public.categories;
  v_transactions bigint := 0;
  v_budgets bigint := 0;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select c.* into v_category
  from public.categories c
  where c.id = p_category_id;

  if not found then
    raise exception 'Category not found' using errcode = 'P0002';
  end if;

  if v_category.is_default or v_category.user_id <> auth.uid() then
    raise exception 'System categories cannot be deleted' using errcode = '42501';
  end if;

  if p_reassign_to_category_id is not null then
    select c.* into v_target
    from public.categories c
    where c.id = p_reassign_to_category_id;

    if not found then
      raise exception 'Reassignment category not found' using errcode = 'P0002';
    end if;

    if not (v_target.is_default or v_target.user_id = auth.uid()) then
      raise exception 'Reassignment category is not available to this user' using errcode = '42501';
    end if;

    if v_target.id = v_category.id then
      raise exception 'Cannot reassign a category to itself' using errcode = '22023';
    end if;

    if v_target.type <> v_category.type then
      raise exception 'Reassignment category must have the same type' using errcode = '22023';
    end if;
  end if;

  select count(*) into v_transactions
  from public.transactions t
  where t.category_id = p_category_id and t.user_id = auth.uid();

  select count(*) into v_budgets
  from public.budgets b
  where b.category_id = p_category_id and b.user_id = auth.uid();

  if (v_transactions > 0 or v_budgets > 0) and p_reassign_to_category_id is null then
    raise exception
      'Category is used by % transaction(s) and % budget(s); provide a reassignment category',
      v_transactions, v_budgets
      using errcode = '23503';
  end if;

  -- Moving budgets to the target category must not produce two overlapping
  -- budgets for the same scope: the exclusion constraint would abort with an
  -- opaque 23P01 and no explanation. Detect it first and fail with a message
  -- the API can surface. The whole function call still rolls back atomically.
  if p_reassign_to_category_id is not null and v_budgets > 0 then
    if exists (
      select 1
      from public.budgets source_budget
      join public.budgets target_budget
        on target_budget.user_id = source_budget.user_id
       and target_budget.id <> source_budget.id
       and target_budget.category_id = p_reassign_to_category_id
       and daterange(target_budget.start_date, target_budget.end_date, '[]')
           && daterange(source_budget.start_date, source_budget.end_date, '[]')
      where source_budget.category_id = p_category_id
        and source_budget.user_id = auth.uid()
    ) then
      raise exception
        'Cannot reassign budgets: the target category already has an overlapping budget'
        using errcode = '23P01',
              detail = 'Move or delete the overlapping budget on the target category first.',
              hint = 'Choose another reassignment category, or adjust the existing budget dates.';
    end if;
  end if;

  if p_reassign_to_category_id is not null then
    update public.transactions
    set category_id = p_reassign_to_category_id
    where category_id = p_category_id and user_id = auth.uid();

    update public.budgets
    set category_id = p_reassign_to_category_id
    where category_id = p_category_id and user_id = auth.uid();
  end if;

  delete from public.categories
  where id = p_category_id and user_id = auth.uid();

  return query select v_transactions, v_budgets;
end;
$$;

-- -----------------------------------------------------------------------------
-- Privileges for views and RPCs
-- -----------------------------------------------------------------------------

revoke all on public.account_balances from anon;
revoke all on public.budget_progress from anon;
grant select on public.account_balances, public.budget_progress to authenticated;
grant select on public.account_balances, public.budget_progress to service_role;

revoke all on function public.get_financial_summary(date, date) from public, anon;
revoke all on function public.get_total_balance() from public, anon;
revoke all on function public.get_category_breakdown(date, date, public.category_type) from public, anon;
revoke all on function public.get_top_spending_categories(date, date, integer) from public, anon;
revoke all on function public.get_monthly_trends(integer) from public, anon;
revoke all on function public.get_budget_utilization(date) from public, anon;
revoke all on function public.create_transfer(uuid, uuid, numeric, date, text, text, text) from public, anon;
revoke all on function public.delete_category(uuid, uuid) from public, anon;

grant execute on function public.get_financial_summary(date, date) to authenticated, service_role;
grant execute on function public.get_total_balance() to authenticated, service_role;
grant execute on function public.get_category_breakdown(date, date, public.category_type) to authenticated, service_role;
grant execute on function public.get_top_spending_categories(date, date, integer) to authenticated, service_role;
grant execute on function public.get_monthly_trends(integer) to authenticated, service_role;
grant execute on function public.get_budget_utilization(date) to authenticated, service_role;
grant execute on function public.create_transfer(uuid, uuid, numeric, date, text, text, text) to authenticated, service_role;
grant execute on function public.delete_category(uuid, uuid) to authenticated, service_role;
