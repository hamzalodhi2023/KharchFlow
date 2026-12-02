-- =============================================================================
-- 004_triggers.sql
-- Profile provisioning, email sync, updated_at maintenance and integrity
-- checks that protect every write path (including service-role writes).
-- =============================================================================

set search_path = public, extensions;

-- -----------------------------------------------------------------------------
-- updated_at maintenance
-- -----------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create trigger accounts_set_updated_at
  before update on public.accounts
  for each row execute function public.set_updated_at();

create trigger categories_set_updated_at
  before update on public.categories
  for each row execute function public.set_updated_at();

create trigger transactions_set_updated_at
  before update on public.transactions
  for each row execute function public.set_updated_at();

create trigger budgets_set_updated_at
  before update on public.budgets
  for each row execute function public.set_updated_at();

-- -----------------------------------------------------------------------------
-- Profile initialization for new auth.users rows
-- SECURITY DEFINER is required because auth.users is owned by the auth schema.
-- search_path is pinned and EXECUTE is revoked below.
-- -----------------------------------------------------------------------------

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_full_name text;
begin
  v_full_name := coalesce(
    nullif(btrim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
    'KharchFlow User'
  );

  insert into public.profiles (id, full_name, email)
  values (new.id, v_full_name, coalesce(new.email, ''))
  on conflict (id) do nothing;

  return new;
end;
$$;

comment on function public.handle_new_user() is
  'Creates the public profile row when a Supabase Auth user is created.';

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Keep profiles.email in sync when the email changes in Supabase Auth.
create or replace function public.handle_user_email_updated()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.profiles
  set email = new.email
  where id = new.id;

  return new;
end;
$$;

drop trigger if exists on_auth_user_email_updated on auth.users;
create trigger on_auth_user_email_updated
  after update of email on auth.users
  for each row
  when (new.email is distinct from old.email)
  execute function public.handle_user_email_updated();

revoke all on function public.handle_new_user() from public, anon, authenticated;
revoke all on function public.handle_user_email_updated() from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Transaction integrity
-- * related records must belong to the same user
-- * category type must match the transaction type
-- * transfers must not carry a category or payment method (also a table check)
-- These checks also protect writes made with the service role, where RLS does
-- not apply.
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
begin
  if not exists (
    select 1 from public.accounts a
    where a.id = new.account_id and a.user_id = new.user_id
  ) then
    raise exception 'Account does not belong to this user' using errcode = '42501';
  end if;

  if new.transfer_account_id is not null and not exists (
    select 1 from public.accounts a
    where a.id = new.transfer_account_id and a.user_id = new.user_id
  ) then
    raise exception 'Transfer destination account does not belong to this user' using errcode = '42501';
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

create trigger transactions_validate_consistency
  before insert or update on public.transactions
  for each row execute function public.validate_transaction_consistency();

-- -----------------------------------------------------------------------------
-- Budget integrity: budgets target expense categories only, and the category
-- must be available to the budget owner.
-- -----------------------------------------------------------------------------

create or replace function public.validate_budget_consistency()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_category_type public.category_type;
  v_category_owner uuid;
  v_category_is_default boolean;
begin
  if new.category_id is null then
    return new;
  end if;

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

  if v_category_type <> 'expense' then
    raise exception 'Budgets can only target expense categories' using errcode = '22023';
  end if;

  return new;
end;
$$;

create trigger budgets_validate_consistency
  before insert or update on public.budgets
  for each row execute function public.validate_budget_consistency();

-- -----------------------------------------------------------------------------
-- A category's type cannot change while transactions or budgets reference it:
-- that would silently corrupt income/expense classification.
-- -----------------------------------------------------------------------------

create or replace function public.prevent_category_type_change()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.type is distinct from old.type then
    if exists (select 1 from public.transactions t where t.category_id = new.id)
       or exists (select 1 from public.budgets b where b.category_id = new.id) then
      raise exception 'Category type cannot change while transactions or budgets reference it'
        using errcode = '23514';
    end if;
  end if;

  return new;
end;
$$;

create trigger categories_prevent_type_change
  before update on public.categories
  for each row execute function public.prevent_category_type_change();
