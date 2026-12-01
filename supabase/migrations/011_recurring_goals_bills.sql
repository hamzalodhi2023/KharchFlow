-- =============================================================================
-- 011_recurring_goals_bills.sql
-- Recurring transactions, savings goals and bill reminders.
--
-- Design notes
--   * Every table is user-owned. RLS derives ownership from auth.uid(); the
--     browser never supplies a trusted user id.
--   * Derived values (goal progress, bill overdue state, budget alerts) are
--     never stored. They are computed from the source rows by the app, both
--     online and from the offline mirror, so the two can never disagree.
--   * Idempotency: a scheduled transaction keeps a deterministic primary key
--     derived from (schedule id, occurrence date), and contributions/payments
--     carry a unique (user_id, idempotency_key). Replaying a queued offline
--     write therefore raises 23505 instead of creating a second record, which
--     the sync engine already treats as success.
-- =============================================================================

set search_path = public, extensions;

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------

create type public.recurrence_frequency as enum ('daily', 'weekly', 'monthly', 'yearly');
create type public.recurring_status as enum ('active', 'paused', 'cancelled');
create type public.goal_status as enum ('active', 'paused', 'completed', 'archived');
create type public.contribution_kind as enum ('deposit', 'withdrawal');
create type public.bill_frequency as enum ('once', 'weekly', 'monthly', 'yearly');
create type public.bill_status as enum ('unpaid', 'paid');

-- -----------------------------------------------------------------------------
-- recurring_transactions - a schedule, not a transaction.
-- -----------------------------------------------------------------------------

create table public.recurring_transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  title text not null
    constraint recurring_transactions_title_chk check (char_length(btrim(title)) between 1 and 140),
  description text
    constraint recurring_transactions_description_chk
      check (description is null or char_length(description) <= 500),
  amount numeric(14, 2) not null
    constraint recurring_transactions_amount_chk
      check (amount > 0 and amount <= 999999999999.99),
  -- A schedule creates one income or expense row; transfers are excluded so a
  -- replay can never move money between two accounts twice.
  type public.transaction_type not null
    constraint recurring_transactions_type_chk check (type in ('income', 'expense')),
  account_id uuid not null references public.accounts (id) on delete cascade,
  category_id uuid not null references public.categories (id) on delete no action,
  payment_method public.payment_method,
  frequency public.recurrence_frequency not null,
  start_date date not null,
  end_date date,
  next_occurrence_date date not null,
  last_run_on date,
  status public.recurring_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint recurring_transactions_dates_chk
    check (end_date is null or end_date >= start_date)
);

comment on table public.recurring_transactions is
  'A schedule that materialises one transaction per occurrence. next_occurrence_date is advanced by the client after each run, so overdue occurrences are created deterministically when the app next opens.';
comment on column public.recurring_transactions.next_occurrence_date is
  'First occurrence date that has not been created yet. Never earlier than start_date.';

create index recurring_transactions_user_next_idx
  on public.recurring_transactions (user_id, next_occurrence_date)
  where status = 'active';

-- -----------------------------------------------------------------------------
-- savings_goals
-- -----------------------------------------------------------------------------

create table public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null
    constraint savings_goals_name_chk check (char_length(btrim(name)) between 1 and 80),
  description text
    constraint savings_goals_description_chk
      check (description is null or char_length(description) <= 500),
  target_amount numeric(14, 2) not null
    constraint savings_goals_target_chk
      check (target_amount > 0 and target_amount <= 999999999999.99),
  currency text not null default 'PKR'
    constraint savings_goals_currency_chk check (currency ~ '^[A-Z]{3}$'),
  target_date date,
  status public.goal_status not null default 'active',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.savings_goals is
  'A savings target. The saved amount is the sum of its contributions, never a stored column.';

create index savings_goals_user_status_idx
  on public.savings_goals (user_id, status);

-- -----------------------------------------------------------------------------
-- savings_contributions - money into or out of a goal.
-- Deliberately NOT transactions: a goal contribution is not income or an
-- expense, and must never change the financial summary.
-- -----------------------------------------------------------------------------

create table public.savings_contributions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  goal_id uuid not null references public.savings_goals (id) on delete cascade,
  amount numeric(14, 2) not null
    constraint savings_contributions_amount_chk
      check (amount > 0 and amount <= 999999999999.99),
  kind public.contribution_kind not null,
  contribution_date date not null,
  note text
    constraint savings_contributions_note_chk
      check (note is null or char_length(note) <= 500),
  idempotency_key text not null
    constraint savings_contributions_key_chk check (char_length(idempotency_key) between 8 and 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint savings_contributions_idempotency_unique unique (user_id, idempotency_key)
);

comment on table public.savings_contributions is
  'Deposits and withdrawals for a goal. Separated from transactions so goal savings never count as income or spending.';

create index savings_contributions_goal_date_idx
  on public.savings_contributions (goal_id, contribution_date desc);

-- -----------------------------------------------------------------------------
-- bills - a bill is its current due cycle; bill_payments keeps the history.
-- -----------------------------------------------------------------------------

create table public.bills (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  name text not null
    constraint bills_name_chk check (char_length(btrim(name)) between 1 and 80),
  category_id uuid references public.categories (id) on delete no action,
  amount numeric(14, 2)
    constraint bills_amount_chk
      check (amount is null or (amount > 0 and amount <= 999999999999.99)),
  currency text not null default 'PKR'
    constraint bills_currency_chk check (currency ~ '^[A-Z]{3}$'),
  due_date date not null,
  frequency public.bill_frequency not null default 'once',
  reminder_days_before smallint not null default 3
    constraint bills_reminder_days_chk check (reminder_days_before between 0 and 30),
  status public.bill_status not null default 'unpaid',
  notes text
    constraint bills_notes_chk check (notes is null or char_length(notes) <= 500),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

comment on table public.bills is
  'A bill due on due_date. A repeating bill advances due_date when it is paid; every payment is kept in bill_payments.';
comment on column public.bills.status is
  'unpaid or paid. Overdue is derived from due_date and status, never stored, so it stays correct without a background job.';

create index bills_user_due_idx
  on public.bills (user_id, due_date);

create table public.bill_payments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  bill_id uuid not null references public.bills (id) on delete cascade,
  due_date date not null,
  amount numeric(14, 2)
    constraint bill_payments_amount_chk
      check (amount is null or (amount > 0 and amount <= 999999999999.99)),
  paid_on date not null default current_date,
  idempotency_key text not null
    constraint bill_payments_key_chk check (char_length(idempotency_key) between 8 and 120),
  created_at timestamptz not null default now(),
  -- One payment per bill per due date: marking the same cycle paid twice, even
  -- from two devices, cannot create a second record.
  constraint bill_payments_due_unique unique (user_id, bill_id, due_date),
  constraint bill_payments_idempotency_unique unique (user_id, idempotency_key)
);

comment on table public.bill_payments is
  'Immutable payment log. The unique (bill_id, due_date) pair is the duplicate guard for mark-as-paid.';

create index bill_payments_bill_paid_idx
  on public.bill_payments (bill_id, paid_on desc);

-- -----------------------------------------------------------------------------
-- updated_at maintenance (same trigger function as migration 004)
-- -----------------------------------------------------------------------------

create trigger recurring_transactions_set_updated_at
  before update on public.recurring_transactions
  for each row execute function public.set_updated_at();

create trigger savings_goals_set_updated_at
  before update on public.savings_goals
  for each row execute function public.set_updated_at();

create trigger savings_contributions_set_updated_at
  before update on public.savings_contributions
  for each row execute function public.set_updated_at();

create trigger bills_set_updated_at
  before update on public.bills
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Row Level Security
-- -----------------------------------------------------------------------------

alter table public.recurring_transactions enable row level security;
alter table public.savings_goals enable row level security;
alter table public.savings_contributions enable row level security;
alter table public.bills enable row level security;
alter table public.bill_payments enable row level security;

create policy recurring_transactions_select_own
  on public.recurring_transactions for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy recurring_transactions_insert_own
  on public.recurring_transactions for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and public.is_owned_account(account_id)
    and public.is_category_usable(category_id)
  );

create policy recurring_transactions_update_own
  on public.recurring_transactions for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and public.is_owned_account(account_id)
    and public.is_category_usable(category_id)
  );

create policy recurring_transactions_delete_own
  on public.recurring_transactions for delete
  to authenticated
  using (user_id = (select auth.uid()));

create policy savings_goals_select_own
  on public.savings_goals for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy savings_goals_insert_own
  on public.savings_goals for insert
  to authenticated
  with check (user_id = (select auth.uid()));

create policy savings_goals_update_own
  on public.savings_goals for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy savings_goals_delete_own
  on public.savings_goals for delete
  to authenticated
  using (user_id = (select auth.uid()));

create policy savings_contributions_select_own
  on public.savings_contributions for select
  to authenticated
  using (user_id = (select auth.uid()));

-- The goal must belong to the caller too, so a contribution can never be
-- attached to somebody else's goal.
create policy savings_contributions_insert_own
  on public.savings_contributions for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.savings_goals g
      where g.id = goal_id and g.user_id = (select auth.uid())
    )
  );

create policy savings_contributions_update_own
  on public.savings_contributions for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.savings_goals g
      where g.id = goal_id and g.user_id = (select auth.uid())
    )
  );

create policy savings_contributions_delete_own
  on public.savings_contributions for delete
  to authenticated
  using (user_id = (select auth.uid()));

create policy bills_select_own
  on public.bills for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy bills_insert_own
  on public.bills for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and (category_id is null or public.is_category_usable(category_id))
  );

create policy bills_update_own
  on public.bills for update
  to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (category_id is null or public.is_category_usable(category_id))
  );

create policy bills_delete_own
  on public.bills for delete
  to authenticated
  using (user_id = (select auth.uid()));

create policy bill_payments_select_own
  on public.bill_payments for select
  to authenticated
  using (user_id = (select auth.uid()));

create policy bill_payments_insert_own
  on public.bill_payments for insert
  to authenticated
  with check (
    user_id = (select auth.uid())
    and exists (
      select 1 from public.bills b
      where b.id = bill_id and b.user_id = (select auth.uid())
    )
  );

create policy bill_payments_delete_own
  on public.bill_payments for delete
  to authenticated
  using (user_id = (select auth.uid()));


-- Table-level grants for PostgREST / Supabase roles.
-- Required because tables created via direct SQL bypass Supabase's
-- automatic grant application.
grant select, insert, update, delete on public.recurring_transactions to authenticated;
grant select, insert, update, delete on public.savings_goals to authenticated;
grant select, insert, update, delete on public.savings_contributions to authenticated;
grant select, insert, update, delete on public.bills to authenticated;
grant select, insert, update, delete on public.bill_payments to authenticated;
