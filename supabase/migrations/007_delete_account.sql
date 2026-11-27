-- =============================================================================
-- 007_delete_account.sql
-- Self-service account deletion.
--
-- Supabase Auth only allows deleting users with the service role key, which
-- must never reach a browser. This function performs the deletion inside the
-- database instead: it is SECURITY DEFINER, derives the target user from
-- auth.uid() and never accepts a user id from the caller, so one user can only
-- ever delete their own account.
--
-- Order matters. transactions.account_id, transactions.category_id and
-- budgets.category_id are ON DELETE NO ACTION, so the child rows have to go
-- before the accounts and custom categories they reference. Deleting the
-- auth.users row at the end cascades to public.profiles, auth.identities,
-- auth.sessions and auth.refresh_tokens, which revokes every active session.
-- =============================================================================

create or replace function public.delete_own_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user_id uuid := auth.uid();
begin
  if v_user_id is null then
    raise exception 'delete_own_account requires an authenticated user'
      using errcode = '42501';
  end if;

  delete from public.transactions where user_id = v_user_id;
  delete from public.budgets where user_id = v_user_id;
  delete from public.accounts where user_id = v_user_id;
  -- System default categories have user_id = null and are shared, so this only
  -- removes the caller's own custom categories.
  delete from public.categories where user_id = v_user_id;

  delete from auth.users where id = v_user_id;
end;
$$;

comment on function public.delete_own_account() is
  'Permanently deletes the calling user: transactions, budgets, accounts, custom categories, profile and the auth.users row. Takes no arguments and cannot target another user.';

-- Only signed-in users may call it; anon and the implicit PUBLIC grant are
-- revoked so an unauthenticated request fails before the body runs.
revoke all on function public.delete_own_account() from public, anon;
grant execute on function public.delete_own_account() to authenticated;
