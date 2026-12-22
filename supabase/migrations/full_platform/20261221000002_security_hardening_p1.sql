-- ============================================================================
-- TobDee Security Hardening Migration (P1: M-05, M-07, search_path Hygiene)
-- Idempotent, safe to apply after 20261221000001_security_hardening_p0.sql.
-- ============================================================================

begin;

-- ============================================================================
-- 1. M-05: Fix PDPA execute_pdpa_erasure() FK crash on appeals, add integrity
--          guards, and clear all remaining PII columns.
-- ============================================================================
-- Allow appeals.respondent_pseudonym_id to be NULL once a respondent's identity is erased
alter table public.appeals
  alter column respondent_pseudonym_id drop not null;

create or replace function public.execute_pdpa_erasure(
  p_user_id uuid,
  p_request_id uuid,
  p_admin_id uuid,
  p_ledger_retention_years integer default 7
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_pseudonym_id uuid;
  v_req public.erasure_requests%rowtype;
begin
  if p_ledger_retention_years is null or p_ledger_retention_years < 1 or p_ledger_retention_years > 15 then
    raise exception 'ERR_VALIDATION_FAILED: invalid ledger retention years';
  end if;

  if not public.has_role(p_admin_id, 'admin') then
    raise exception 'ERR_FORBIDDEN: admin role required to execute erasure';
  end if;

  select * into v_req
  from public.erasure_requests
  where id = p_request_id
    and user_id = p_user_id
  for update;

  if not found then
    raise exception 'ERR_NOT_FOUND: erasure request not found for user';
  end if;

  if v_req.status in ('PENDING_OBLIGATIONS', 'COMPLETED', 'PARTIALLY_RETAINED_LEGAL', 'REJECTED') then
    raise exception 'ERR_FORBIDDEN: erasure request cannot be executed in status %', v_req.status;
  end if;

  select pseudonym_id into v_pseudonym_id
  from public.respondent_profiles
  where user_id = p_user_id
  for update;

  -- Tier 1: Identity Vault & PII removal.
  update identity_vault.user_identities
  set provider_reference_hash = null,
      duplicate_signal_hash = null,
      phone_verified_at = null,
      erased_at = now(),
      updated_at = now()
  where user_id = p_user_id;

  update identity_vault.payout_accounts
  set account_ref_masked = 'ERASED',
      erased_at = now(),
      updated_at = now()
  where user_id = p_user_id;

  update public.identity_verifications
  set provider_ref = null
  where user_id = p_user_id;

  if to_regclass('public.profile_attributes') is not null then
    execute 'delete from public.profile_attributes where user_id = $1' using p_user_id;
  end if;

  update public.users
  set display_name = 'บัญชีที่ลบข้อมูลแล้ว',
      status = 'closed',
      avatar_path = null,
      avatar_updated_at = null,
      updated_at = now()
  where id = p_user_id;

  -- Tier 2: Irreversibly anonymize research responses, consents, AND appeals
  -- (appeals.respondent_pseudonym_id must be cleared BEFORE respondent_profiles.pseudonym_id to avoid FK violation).
  if v_pseudonym_id is not null then
    update public.appeals
    set respondent_pseudonym_id = null,
        updated_at = now()
    where respondent_pseudonym_id = v_pseudonym_id;

    update public.survey_responses
    set pseudonym_id = null,
        data_identifiability_state = 'anonymized',
        updated_at = now()
    where pseudonym_id = v_pseudonym_id;

    update public.participant_consents
    set pseudonym_id = null
    where pseudonym_id = v_pseudonym_id;
  end if;

  update public.respondent_profiles
  set pseudonym_id = null,
      display_alias = null,
      birth_year = null,
      birth_date = null,
      gender = null,
      marital_status = null,
      region = null,
      province = null,
      residence_type = null,
      household_size = null,
      education_level = null,
      occupations = '{}',
      income_range = null,
      interests = '{}',
      matching_profile_updated_at = null,
      updated_at = now()
  where user_id = p_user_id;

  -- Tier 3: Mark erasure request complete with bounded ledger retention.
  update public.erasure_requests
  set status = 'PARTIALLY_RETAINED_LEGAL',
      identity_erased_at = now(),
      responses_anonymized_at = now(),
      ledger_retention_basis = 'statutory_accounting_and_tax_obligation',
      ledger_retention_until = now() + make_interval(years => p_ledger_retention_years),
      handled_by = p_admin_id,
      updated_at = now()
  where id = p_request_id;
end;
$$;

revoke all on function public.execute_pdpa_erasure(uuid, uuid, uuid, integer)
  from public, anon, authenticated;
grant execute on function public.execute_pdpa_erasure(uuid, uuid, uuid, integer)
  to service_role;

-- ============================================================================
-- 2. M-07: Tighten public.quality_flags INSERT policy (status must be OPEN
--          and response must be in an active reviewable state).
-- ============================================================================
drop policy if exists "researcher_or_admin_raises_quality_flag" on public.quality_flags;
create policy "researcher_or_admin_raises_quality_flag"
  on public.quality_flags
  for insert
  to authenticated
  with check (
    (public.has_role(auth.uid(), 'admin') and raised_by = 'admin')
    or (
      raised_by = 'researcher'
      and raised_by_user_id = auth.uid()
      and status = 'OPEN'
      and exists (
        select 1
        from public.survey_responses sr
        join public.surveys s on s.id = sr.survey_id
        join public.research_projects rp on rp.id = s.project_id
        where sr.id = response_id
          and rp.owner_id = auth.uid()
          and sr.status in ('SUBMITTED', 'PENDING_REVIEW', 'UNDER_REVIEW')
      )
    )
  );

-- ============================================================================
-- 3. Harden function search_path & revoke direct RPC execute on trigger functions
-- ============================================================================
do $$
begin
  if to_regprocedure('public.lock_sandbox_draft(uuid,uuid,uuid,timestamptz)') is not null then
    alter function public.lock_sandbox_draft(uuid, uuid, uuid, timestamptz)
      set search_path = public, pg_temp;
  end if;
  if to_regprocedure('public.prevent_audit_log_mutation()') is not null then
    alter function public.prevent_audit_log_mutation() set search_path = public, pg_temp;
  end if;
  if to_regprocedure('public.prevent_ledger_entry_mutation()') is not null then
    alter function public.prevent_ledger_entry_mutation() set search_path = public, pg_temp;
  end if;
end $$;

revoke all on function public.guard_research_project_mutation() from public, anon, authenticated;
revoke all on function public.guard_respondent_profile_mutation() from public, anon, authenticated;
revoke all on function public.guard_users_mutation() from public, anon, authenticated;

commit;
