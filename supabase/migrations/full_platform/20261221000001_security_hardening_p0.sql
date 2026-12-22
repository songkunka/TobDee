-- ============================================================================
-- TobDee Security Hardening Migration (P0: C-01..C-04, H-01..H-06)
-- Idempotent, safe to apply on staging, production, or local sandbox DBs.
-- ============================================================================

begin;

-- ============================================================================
-- 1. C-01: Withdrawal Idempotency Isolation + Hardened Double-Entry Ledger RPC
-- ============================================================================
alter table public.withdrawal_requests
  drop constraint if exists withdrawal_requests_idempotency_key_key;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'uq_withdrawal_user_idempotency'
  ) then
    alter table public.withdrawal_requests
      add constraint uq_withdrawal_user_idempotency unique (user_id, idempotency_key);
  end if;
end $$;

create or replace function public.post_double_entry_tx(
  p_idempotency_key text,
  p_tx_type text,
  p_reference_type text,
  p_reference_id text,
  p_mode text,
  p_created_by uuid,
  p_metadata_json jsonb,
  p_entries jsonb
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_existing public.ledger_transactions%rowtype;
  v_tx_id uuid;
  v_debit_sum bigint := 0;
  v_credit_sum bigint := 0;
  v_entry jsonb;
  v_account_id uuid;
  v_balance bigint;
  v_delta bigint;
  v_project_id uuid;
begin
  -- Idempotent replay must match original transaction intent & actor.
  select * into v_existing
  from public.ledger_transactions
  where idempotency_key = p_idempotency_key;

  if found then
    if v_existing.tx_type is distinct from p_tx_type
       or v_existing.reference_type is distinct from p_reference_type
       or v_existing.reference_id is distinct from p_reference_id
       or v_existing.created_by is distinct from p_created_by then
      raise exception 'ERR_IDEMPOTENCY_CONFLICT: mismatched replay for key %', p_idempotency_key;
    end if;
    return v_existing.id;
  end if;

  if p_entries is null or jsonb_typeof(p_entries) <> 'array' or jsonb_array_length(p_entries) < 2 then
    raise exception 'ERR_VALIDATION_FAILED: double-entry tx requires at least 2 entries';
  end if;

  insert into public.ledger_transactions (
    idempotency_key,
    tx_type,
    reference_type,
    reference_id,
    mode,
    created_by,
    metadata_json
  ) values (
    p_idempotency_key,
    p_tx_type,
    p_reference_type,
    p_reference_id,
    p_mode,
    p_created_by,
    coalesce(p_metadata_json, '{}'::jsonb)
  )
  returning id into v_tx_id;

  -- Lock accounts in deterministic order to avoid AB/BA deadlocks.
  for v_entry in
    select e
    from jsonb_array_elements(p_entries) as e
    order by e->>'account_type', e->>'owner_type', e->>'owner_id', e->>'direction'
  loop
    if coalesce((v_entry->>'amount_satang')::bigint, 0) <= 0 then
      raise exception 'ERR_VALIDATION_FAILED: entry amount must be positive';
    end if;

    insert into public.ledger_accounts (account_type, owner_type, owner_id, currency)
    values (
      v_entry->>'account_type',
      v_entry->>'owner_type',
      v_entry->>'owner_id',
      'THB'
    )
    on conflict (account_type, owner_type, owner_id, currency) do nothing;

    select id into v_account_id
    from public.ledger_accounts
    where account_type = v_entry->>'account_type'
      and owner_type = v_entry->>'owner_type'
      and owner_id = v_entry->>'owner_id'
      and currency = 'THB'
    for update;

    insert into public.ledger_entries (
      transaction_id,
      account_id,
      direction,
      amount_satang
    ) values (
      v_tx_id,
      v_account_id,
      v_entry->>'direction',
      (v_entry->>'amount_satang')::bigint
    );

    if v_entry->>'direction' = 'DEBIT' then
      v_debit_sum := v_debit_sum + (v_entry->>'amount_satang')::bigint;
    else
      v_credit_sum := v_credit_sum + (v_entry->>'amount_satang')::bigint;
    end if;

    -- Prevent negative balance on guarded user/project/pending accounts.
    if (v_entry->>'account_type') in (
      'project_available',
      'project_reserved',
      'respondent_available',
      'withdrawal_pending'
    ) then
      select coalesce(sum(case when direction = 'CREDIT' then amount_satang else -amount_satang end), 0)
      into v_balance
      from public.ledger_entries
      where account_id = v_account_id;

      if v_balance < 0 then
        raise exception 'ERR_INSUFFICIENT_BALANCE: negative balance on %', (v_entry->>'account_type');
      end if;
    end if;

    -- Synchronize project_wallets cache inside the same ACID transaction.
    if (v_entry->>'owner_type') = 'project'
       and (v_entry->>'account_type') in ('project_available', 'project_reserved') then
      v_project_id := (v_entry->>'owner_id')::uuid;
      insert into public.project_wallets (project_id, available_satang, reserved_satang)
      values (v_project_id, 0, 0)
      on conflict (project_id) do nothing;

      v_delta := case
        when v_entry->>'direction' = 'CREDIT' then (v_entry->>'amount_satang')::bigint
        else -(v_entry->>'amount_satang')::bigint
      end;

      if v_entry->>'account_type' = 'project_available' then
        update public.project_wallets
        set available_satang = available_satang + v_delta,
            updated_at = now()
        where project_id = v_project_id;
      else
        update public.project_wallets
        set reserved_satang = reserved_satang + v_delta,
            updated_at = now()
        where project_id = v_project_id;
      end if;
    end if;
  end loop;

  if v_debit_sum <> v_credit_sum then
    raise exception 'ERR_UNBALANCED_LEDGER: debit (%) <> credit (%)', v_debit_sum, v_credit_sum;
  end if;

  return v_tx_id;
end;
$$;

revoke all on function public.post_double_entry_tx(text, text, text, text, text, uuid, jsonb, jsonb)
  from public, anon, authenticated;
grant execute on function public.post_double_entry_tx(text, text, text, text, text, uuid, jsonb, jsonb)
  to service_role;

-- ============================================================================
-- 2. C-02 / C-03 / C-04 / H-05: Revoke Direct PostgREST Writes on Protected Tables
--    All mutations route through validated Next.js APIs / service_role RPCs.
-- ============================================================================
revoke insert, update, delete on
  public.survey_versions,
  public.survey_sections,
  public.questions,
  public.question_options,
  public.quotas,
  public.target_criteria,
  public.ai_reviews,
  public.ai_review_decisions,
  public.ethics_documents,
  public.erasure_requests,
  public.response_answers
from anon, authenticated;

revoke update, delete on public.surveys from anon, authenticated;

drop policy if exists "owner_or_reviewer_ai_reviews" on public.ai_reviews;
drop policy if exists "owner_or_reviewer_reads_ai_reviews" on public.ai_reviews;
create policy "owner_or_reviewer_reads_ai_reviews" on public.ai_reviews
  for select to authenticated
  using (
    public.has_role(auth.uid(), 'admin')
    or public.has_role(auth.uid(), 'ethics_reviewer')
    or exists (
      select 1 from public.research_projects rp
      where rp.id = project_id and rp.owner_id = auth.uid()
    )
  );

drop policy if exists "respondent_inserts_own_answers" on public.response_answers;

-- Enforce server-side fee calculation in configure_sandbox_survey & publish_sandbox_survey
create or replace function public.configure_sandbox_survey(
  p_project uuid,
  p_actor uuid,
  p_version uuid,
  p_updated timestamptz,
  p_reward bigint,
  p_criteria jsonb,
  p_target integer,
  p_label text
)
returns jsonb
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v public.survey_versions%rowtype;
  v_bps integer;
  fee bigint;
begin
  v := public.lock_sandbox_draft(p_project, p_actor, p_version, p_updated);
  if p_reward not between 0 and 500000
     or p_target not between 1 and 100000
     or char_length(trim(p_label)) not between 1 and 120
     or p_criteria - 'gender' - 'province' <> '{}'
     or exists(select 1 from public.ai_reviews where survey_version_id = v.id and status = 'COMPLETED' and review_type = 'ethics')
     or exists(select 1 from public.ethics_documents where approved_version_id = v.id)
     or exists(select 1 from public.ethics_reviews where survey_version_id = v.id)
     or exists(select 1 from public.admin_project_reviews where survey_version_id = v.id)
  then
    raise exception 'settings frozen or invalid';
  end if;

  select coalesce((value_json #>> '{}')::integer, 3500)
  into v_bps
  from public.system_configs
  where key = 'platform_fee_bps';
  v_bps := coalesce(v_bps, 3500);

  fee := (p_reward * v_bps + 5000) / 10000;

  insert into public.target_criteria(survey_version_id, criteria_json)
  values (v.id, p_criteria)
  on conflict (survey_version_id) do update
    set criteria_json = excluded.criteria_json,
        updated_at = now();

  update public.quotas
  set label = p_label, target_count = p_target, updated_at = now()
  where survey_version_id = v.id;

  if not found then
    insert into public.quotas(survey_version_id, label, target_count)
    values (v.id, p_label, p_target);
  end if;

  update public.survey_versions
  set reward_satang_snapshot = p_reward,
      platform_fee_bps_snapshot = v_bps,
      platform_fee_satang_snapshot = fee,
      total_cost_per_response_satang = p_reward + fee,
      updated_at = clock_timestamp()
  where id = v.id;

  return jsonb_build_object('versionId', v.id);
end;
$$;

revoke all on function public.configure_sandbox_survey(uuid, uuid, uuid, timestamptz, bigint, jsonb, integer, text)
  from public, anon, authenticated;
grant execute on function public.configure_sandbox_survey(uuid, uuid, uuid, timestamptz, bigint, jsonb, integer, text)
  to service_role;

create or replace function public.publish_sandbox_survey(
  p_project uuid,
  p_actor uuid,
  p_version uuid,
  p_updated timestamptz,
  p_required bigint,
  p_status text,
  p_previous text
)
returns text
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v public.survey_versions%rowtype;
  p public.research_projects%rowtype;
  policy public.ethics_policies%rowtype;
  v_bps integer;
  v_expected_fee bigint;
  amount bigint;
  account jsonb;
begin
  v := public.lock_sandbox_draft(p_project, p_actor, p_version, p_updated);
  select * into strict p from public.research_projects where id = p_project and status = p_previous;
  select * into strict policy from public.ethics_policies where category = p.category for share;

  -- Verify platform fee snapshot matches server system_configs before reserving/publishing.
  select coalesce((value_json #>> '{}')::integer, 3500)
  into v_bps
  from public.system_configs
  where key = 'platform_fee_bps';
  v_bps := coalesce(v_bps, 3500);
  v_expected_fee := (v.reward_satang_snapshot * v_bps + 5000) / 10000;

  if v.platform_fee_bps_snapshot <> v_bps
     or v.platform_fee_satang_snapshot <> v_expected_fee
     or v.total_cost_per_response_satang <> (v.reward_satang_snapshot + v_expected_fee) then
    raise exception 'ERR_INVALID_FEE_SNAPSHOT';
  end if;

  select target_count * v.total_cost_per_response_satang into strict amount
  from public.quotas
  where survey_version_id = v.id
  for update;

  if amount is distinct from p_required
     or policy.is_blocked_in_mvp
     or trim(v.consent_content_snapshot) = ''
     or trim(v.consent_version) = ''
     or not exists(
       select 1 from public.survey_sections ss
       join public.questions q on q.section_id = ss.id
       where ss.survey_version_id = v.id
     )
     or not exists(
       select 1 from public.ai_reviews
       where project_id = p.id
         and survey_version_id = v.id
         and review_type = 'ethics'
         and status = 'COMPLETED'
         and is_mock
     )
  then
    raise exception 'incomplete';
  end if;

  if p.status in ('ADMIN_REVIEW', 'DOCUMENT_REVIEW') then
    raise exception 'review pending';
  end if;

  if p_status in ('ADMIN_REVIEW', 'PUBLISHED') then
    if (policy.requires_ec_irb or p.requires_ethics_approval) and not coalesce((
      select decision = 'APPROVED' and reviewer_id <> p_actor and (expiry_date is null or expiry_date > current_date)
      from public.ethics_reviews
      where project_id = p.id and survey_version_id = v.id
      order by created_at desc limit 1
    ), false) then
      raise exception 'ethics';
    end if;

    if exists(
      select 1 from unnest(policy.required_doc_types) as doc(kind)
      where not coalesce((
        select status = 'VERIFIED' and (expiry_date is null or expiry_date > current_date)
        from public.ethics_documents
        where project_id = p.id and approved_version_id = v.id and doc_type = doc.kind
        order by created_at desc limit 1
      ), false)
    ) then
      raise exception 'documents';
    end if;
  end if;

  if p_status = 'PUBLISHED' then
    if p.status = 'NEEDS_REVISION' then
      raise exception 'needs revision';
    end if;

    if (p.is_first_project or coalesce((
      select (value_json #>> '{}')::boolean from public.system_configs where key = 'require_admin_review_all_projects'
    ), true)) and not coalesce((
      select decision = 'APPROVED_FOR_PLATFORM' and admin_id <> p_actor
      from public.admin_project_reviews
      where project_id = p.id and survey_version_id = v.id
      order by created_at desc limit 1
    ), false) then
      raise exception 'admin';
    end if;

    if amount > 0 then
      account := jsonb_build_object('owner_type', 'project', 'owner_id', p.id, 'amount_satang', amount);
      perform public.post_double_entry_tx(
        'reserve:' || p.id || ':' || v.id,
        'PROJECT_RESERVE',
        'survey_versions',
        v.id::text,
        'sandbox',
        p_actor,
        '{}',
        jsonb_build_array(
          account || jsonb_build_object('account_type', 'project_available', 'direction', 'DEBIT'),
          account || jsonb_build_object('account_type', 'project_reserved', 'direction', 'CREDIT')
        )
      );
    end if;

    update public.survey_versions
    set status = 'PUBLISHED', is_locked = true, updated_at = clock_timestamp()
    where id = v.id;
  elsif p_status not in ('DOCUMENT_REVIEW', 'ADMIN_REVIEW') then
    raise exception 'invalid transition';
  end if;

  update public.research_projects
  set status = p_status,
      updated_at = now(),
      published_at = case when p_status = 'PUBLISHED' then now() end
  where id = p.id;

  return p_status;
end;
$$;

revoke all on function public.publish_sandbox_survey(uuid, uuid, uuid, timestamptz, bigint, text, text)
  from public, anon, authenticated;
grant execute on function public.publish_sandbox_survey(uuid, uuid, uuid, timestamptz, bigint, text, text)
  to service_role;

-- Guard public.research_projects against direct client tampering of system flags & blocked categories
create or replace function public.guard_research_project_mutation()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_blocked boolean;
begin
  if auth.role() = 'service_role'
     or (auth.uid() is null and coalesce(current_setting('request.jwt.claims', true), '') = '')
     or public.has_role(auth.uid(), 'admin') then
    return new;
  end if;

  select coalesce(is_blocked_in_mvp, false)
  into v_blocked
  from public.ethics_policies
  where category = new.category;

  if v_blocked then
    raise exception 'ERR_ETHICS_REVIEW_REQUIRED: category_blocked_in_mvp';
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'DRAFT'
       or new.published_at is not null
       or new.closed_at is not null
       or new.risk_level <> 'unassessed' then
      raise exception 'ERR_FORBIDDEN: invalid initial project system fields';
    end if;
    return new;
  end if;

  -- UPDATE by non-admin/non-service_role
  if old.status not in ('DRAFT', 'NEEDS_REVISION') or old.published_at is not null then
    raise exception 'ERR_FORBIDDEN: project_not_editable_in_current_status';
  end if;

  if new.status is distinct from old.status
     or new.published_at is distinct from old.published_at
     or new.closed_at is distinct from old.closed_at
     or new.is_first_project is distinct from old.is_first_project
     or new.requires_ethics_approval is distinct from old.requires_ethics_approval
     or new.risk_level is distinct from old.risk_level
     or new.owner_id is distinct from old.owner_id then
    raise exception 'ERR_FORBIDDEN: immutable project system column';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_research_project_mutation on public.research_projects;
create trigger trg_guard_research_project_mutation
  before insert or update on public.research_projects
  for each row execute function public.guard_research_project_mutation();

-- ============================================================================
-- 3. H-01 / H-02 / H-06: Server-Controlled Avatar, 24h Matching Cooldown & Users Guards
-- ============================================================================
alter table public.users
  add column if not exists avatar_path text null,
  add column if not exists avatar_updated_at timestamptz null;

alter table public.respondent_profiles
  add column if not exists matching_profile_updated_at timestamptz null,
  add column if not exists birth_date date null,
  add column if not exists marital_status text null,
  add column if not exists residence_type text null,
  add column if not exists household_size text null;

-- Drop stale Phase 1 permissive policy if present
drop policy if exists "respondent_profiles_own_all" on public.respondent_profiles;

create or replace function public.guard_respondent_profile_mutation()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_matching_changed boolean;
  v_kyc_verified boolean := false;
begin
  if auth.role() = 'service_role'
     or (auth.uid() is null and coalesce(current_setting('request.jwt.claims', true), '') = '')
     or public.has_role(auth.uid(), 'admin') then
    return new;
  end if;

  if new.user_id is distinct from old.user_id
     or new.pseudonym_id is distinct from old.pseudonym_id
     or new.age_verification_source is distinct from old.age_verification_source
     or new.profile_source is distinct from old.profile_source
     or new.matching_profile_updated_at is distinct from old.matching_profile_updated_at then
    raise exception 'ERR_FORBIDDEN: immutable respondent profile system column';
  end if;

  -- Check KYC verification across both identity_verifications and identity_vault
  select exists (
    select 1 from public.identity_verifications iv
    where iv.user_id = old.user_id and iv.status = 'verified'
  ) or exists (
    select 1 from identity_vault.user_identities ui
    where ui.user_id = old.user_id and ui.legal_verification_status in ('verified', 'mock_verified')
  ) into v_kyc_verified;

  if v_kyc_verified and (
    new.birth_year is distinct from old.birth_year
    or new.birth_date is distinct from old.birth_date
    or new.age_confirmed_18_plus is distinct from old.age_confirmed_18_plus
  ) then
    raise exception 'ERR_FORBIDDEN: birth_date_locked_after_kyc';
  end if;

  v_matching_changed :=
    new.birth_year is distinct from old.birth_year
    or new.birth_date is distinct from old.birth_date
    or new.age_confirmed_18_plus is distinct from old.age_confirmed_18_plus
    or new.gender is distinct from old.gender
    or new.marital_status is distinct from old.marital_status
    or new.region is distinct from old.region
    or new.province is distinct from old.province
    or new.residence_type is distinct from old.residence_type
    or new.household_size is distinct from old.household_size
    or new.education_level is distinct from old.education_level
    or new.occupations is distinct from old.occupations
    or new.income_range is distinct from old.income_range
    or new.interests is distinct from old.interests;

  if v_matching_changed then
    if old.matching_profile_updated_at is not null
       and old.matching_profile_updated_at > now() - interval '24 hours' then
      raise exception 'ERR_RATE_LIMITED: matching_profile_cooldown_24h';
    end if;
    new.matching_profile_updated_at := now();
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_respondent_profile_mutation on public.respondent_profiles;
create trigger trg_guard_respondent_profile_mutation
  before update on public.respondent_profiles
  for each row execute function public.guard_respondent_profile_mutation();

-- Guard public.users against self-unsuspension, is_demo_account spoofing, and avatar_path tampering
create or replace function public.guard_users_mutation()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if auth.role() = 'service_role'
     or (auth.uid() is null and coalesce(current_setting('request.jwt.claims', true), '') = '')
     or public.has_role(auth.uid(), 'admin') then
    return new;
  end if;

  if tg_op = 'INSERT' then
    if new.status <> 'active'
       or coalesce(new.is_demo_account, false) <> false
       or new.avatar_path is not null
       or new.avatar_updated_at is not null then
      raise exception 'ERR_FORBIDDEN: invalid initial user system columns';
    end if;
    return new;
  end if;

  if old.status <> 'active'
     or new.status is distinct from old.status
     or new.is_demo_account is distinct from old.is_demo_account
     or new.avatar_path is distinct from old.avatar_path
     or new.avatar_updated_at is distinct from old.avatar_updated_at then
    raise exception 'ERR_FORBIDDEN: immutable user system column';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_guard_users_mutation on public.users;
create trigger trg_guard_users_mutation
  before insert or update on public.users
  for each row execute function public.guard_users_mutation();

drop policy if exists "users_insert_own_row" on public.users;
create policy "users_insert_own_row" on public.users
  for insert to authenticated
  with check (auth.uid() = id and status = 'active' and coalesce(is_demo_account, false) = false);

drop policy if exists "users_update_own_row" on public.users;
create policy "users_update_own_row" on public.users
  for update to authenticated
  using (auth.uid() = id and status = 'active')
  with check (auth.uid() = id and status = 'active');

-- Remove stale self-service role assignment policies
drop policy if exists "users_self_assign_safe_roles" on public.user_roles;
drop policy if exists "user_roles_insert_self_service" on public.user_roles;

-- ============================================================================
-- 4. H-06: Harden public.appeals INSERT Policy & public.has_role Oracle
-- ============================================================================
drop policy if exists "respondent_creates_own_appeal" on public.appeals;
create policy "respondent_creates_own_appeal" on public.appeals
  for insert to authenticated
  with check (
    status = 'OPEN'
    and decided_by is null
    and decision_note is null
    and decided_at is null
    and exists (
      select 1
      from public.survey_responses sr
      join public.respondent_profiles rp on rp.pseudonym_id = sr.pseudonym_id
      where sr.id = response_id
        and rp.user_id = auth.uid()
        and sr.pseudonym_id = respondent_pseudonym_id
        and sr.status = 'REJECTED_APPEALABLE'
        and sr.appeal_deadline_at is not null
        and sr.appeal_deadline_at >= now()
    )
  );

create or replace function public.has_role(target_user_id uuid, required_role text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select (
    auth.role() = 'service_role'
    or target_user_id = auth.uid()
    or exists (
      select 1 from public.user_roles a
      where a.user_id = auth.uid() and a.role = 'admin'
    )
  )
  and exists (
    select 1 from public.user_roles ur
    where ur.user_id = target_user_id and ur.role = required_role
  );
$$;

revoke all on function public.has_role(uuid, text) from public, anon;
grant execute on function public.has_role(uuid, text) to authenticated, service_role;

-- ============================================================================
-- 5. H-05: Declarative Private Storage Buckets (avatars & ethics-docs)
--    Note: Private buckets (public = false) deny all anon/authenticated reads
--    by default in Supabase Storage when no permissive storage.objects policies exist.
--    (Direct ALTER/CREATE POLICY on storage.objects requires supabase_storage_admin,
--    which is not granted to the SQL Editor postgres role.)
-- ============================================================================
do $$
begin
  insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values
    ('avatars', 'avatars', false, 2097152, array['image/webp', 'image/jpeg', 'image/png']),
    ('ethics-docs', 'ethics-docs', false, 10485760, array['application/pdf', 'image/png', 'image/jpeg'])
  on conflict (id) do update set
    public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;
exception
  when insufficient_privilege then
    raise notice 'Skipped storage.buckets upsert due to role privilege; configure private buckets via Storage API / Dashboard.';
end $$;

commit;
