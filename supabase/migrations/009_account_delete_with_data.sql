-- =============================================================================
-- 009_account_delete_with_data.sql
-- Delete an account together with the transactions that reference it, in one
-- atomic database step.
--
-- Why a function
--   transactions.account_id and transactions.transfer_account_id are
--   ON DELETE NO ACTION, so before this function the only way to remove an
--   account was to delete every linked row from the browser first. A failure
--   halfway through left orphaned intent and a wrong balance. Doing the work
--   inside one function keeps it atomic: either everything changes or nothing.
--
-- Two explicit modes
--   p_transfer_to_account_id = null
--     the account and every transaction touching it are deleted
--   p_transfer_to_account_id = <another own account>
--     income/expense rows move to the target account so history survives;
--     transfers that involve the deleted account are deleted (a transfer cannot
--     exist with only one side)
--
-- Safety
--   security invoker + explicit ownership checks, so RLS applies twice and a
--   caller can only ever touch their own rows. The target account is validated
--   for currency and opening date so a move cannot create an impossible balance.
--
-- Requires approval before it is applied to a shared or production database.
-- =============================================================================

set search_path = public, extensions;

create or replace function public.delete_account_with_data(
  p_account_id uuid,
  p_transfer_to_account_id uuid default null
)
returns table (
  deleted_transactions bigint,
  moved_transactions bigint
)
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
  v_account public.accounts;
  v_target public.accounts;
  v_deleted bigint := 0;
  v_moved bigint := 0;
  v_earliest date;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;

  select a.* into v_account
  from public.accounts a
  where a.id = p_account_id and a.user_id = v_user_id;

  if not found then
    raise exception 'Account not found' using errcode = 'P0002';
  end if;

  if p_transfer_to_account_id is not null then
    select a.* into v_target
    from public.accounts a
    where a.id = p_transfer_to_account_id and a.user_id = v_user_id;

    if not found then
      raise exception 'The account that should keep the transactions was not found'
        using errcode = 'P0002';
    end if;

    if v_target.id = v_account.id then
      raise exception 'Choose a different account to keep the transactions'
        using errcode = '22023';
    end if;

    if v_target.currency <> v_account.currency then
      raise exception 'Transactions can only move to an account in the same currency (%)',
        v_account.currency
        using errcode = '23514',
              hint = 'Choose a target account with the same currency, or delete the transactions instead.';
    end if;

    select min(t.transaction_date) into v_earliest
    from public.transactions t
    where t.user_id = v_user_id
      and t.type <> 'transfer'
      and t.account_id = p_account_id;

    if v_earliest is not null and v_earliest < v_target.opening_date then
      raise exception
        'The target account opens on %, after the oldest transaction (%)',
        v_target.opening_date, v_earliest
        using errcode = '23514',
              hint = 'Choose an account with an earlier opening date, or delete the transactions instead.';
    end if;

    -- A transfer needs both accounts. Remove the ones that touch the deleted
    -- account before the account row disappears.
    delete from public.transactions t
    where t.user_id = v_user_id
      and t.type = 'transfer'
      and (t.account_id = p_account_id or t.transfer_account_id = p_account_id);
    get diagnostics v_deleted = row_count;

    update public.transactions t
    set account_id = p_transfer_to_account_id
    where t.user_id = v_user_id
      and t.type <> 'transfer'
      and t.account_id = p_account_id;
    get diagnostics v_moved = row_count;
  else
    delete from public.transactions t
    where t.user_id = v_user_id
      and (t.account_id = p_account_id or t.transfer_account_id = p_account_id);
    get diagnostics v_deleted = row_count;
  end if;

  delete from public.accounts a
  where a.id = p_account_id and a.user_id = v_user_id;

  return query select v_deleted, v_moved;
end;
$$;

comment on function public.delete_account_with_data(uuid, uuid) is
  'Atomically deletes an account and either deletes or moves its linked transactions. Transfers are removed when moving because one side would no longer exist.';

revoke all on function public.delete_account_with_data(uuid, uuid) from public, anon;
grant execute on function public.delete_account_with_data(uuid, uuid) to authenticated;
