-- ============================================================================
-- TobDee Security Hardening Migration (P2: SQL Wallet Balance Aggregation RPC)
-- Idempotent, safe to apply after P0 & P1 migrations.
-- ============================================================================

begin;

create or replace function public.get_respondent_available_satang(p_user_id uuid)
returns bigint
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select coalesce(
    (
      select sum(case when le.direction = 'CREDIT' then le.amount_satang else -le.amount_satang end)::bigint
      from public.ledger_accounts la
      join public.ledger_entries le on le.account_id = la.id
      where la.account_type = 'respondent_available'
        and la.owner_type = 'user'
        and la.owner_id = p_user_id::text
        and la.currency = 'THB'
    ),
    0::bigint
  );
$$;

revoke all on function public.get_respondent_available_satang(uuid)
  from public, anon, authenticated;
grant execute on function public.get_respondent_available_satang(uuid)
  to service_role;

commit;
