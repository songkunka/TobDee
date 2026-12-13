-- TobDee (ตอบดี) — Step 1 Foundation Migration
-- Architecture v2: isolated identity_vault, RBAC, config-driven rules,
-- policy-driven ethics, self-declared age tracking, append-only audit logs,
-- and PDPA erasure request tracking.

create extension if not exists pgcrypto;

-- ============================================================================
-- 1. ISOLATED IDENTITY VAULT SCHEMA
--    Locked down at PostgreSQL privilege level (never exposed to anon/authenticated).
--    No national ID numbers or ID card images are stored in MVP.
-- ============================================================================
create schema if not exists identity_vault;

revoke all on schema identity_vault from public, anon, authenticated;
grant usage on schema identity_vault to service_role;

create table if not exists identity_vault.user_identities (
  user_id uuid primary key references auth.users (id) on delete cascade,
  legal_verification_status text not null default 'unverified'
    check (legal_verification_status in ('unverified', 'pending', 'mock_verified', 'verified', 'rejected')),
  phone_verified_at timestamptz null,
  provider text not null default 'mock',
  provider_reference_hash text null,
  duplicate_signal_hash text null,
  is_mock boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  erased_at timestamptz null
);

create table if not exists identity_vault.payout_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  channel text not null check (channel in ('mock_promptpay', 'mock_bank', 'promptpay', 'bank')),
  account_ref_masked text not null,
  verification_status text not null default 'unverified'
    check (verification_status in ('unverified', 'pending', 'mock_verified', 'verified', 'rejected')),
  is_mock boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  erased_at timestamptz null
);

revoke all on all tables in schema identity_vault from public, anon, authenticated;
alter default privileges in schema identity_vault revoke all on tables from public, anon, authenticated;
grant select, insert, update, delete on all tables in schema identity_vault to service_role;

alter table identity_vault.user_identities enable row level security;
alter table identity_vault.payout_accounts enable row level security;

-- Explicitly deny direct client roles even if a grant were ever added by mistake.
create policy "deny_all_client_user_identities"
  on identity_vault.user_identities
  for all
  to anon, authenticated
  using (false)
  with check (false);

create policy "deny_all_client_payout_accounts"
  on identity_vault.payout_accounts
  for all
  to anon, authenticated
  using (false)
  with check (false);

-- ============================================================================
-- 2. PUBLIC SCHEMA — ROLES & HELPER FUNCTIONS
-- ============================================================================
create table if not exists public.user_roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null check (role in ('respondent', 'researcher', 'admin', 'ethics_reviewer')),
  granted_by uuid null references auth.users (id) on delete set null,
  granted_at timestamptz not null default now(),
  unique (user_id, role)
);

alter table public.user_roles enable row level security;

create or replace function public.has_role(target_user_id uuid, required_role text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.user_roles ur
    where ur.user_id = target_user_id
      and ur.role = required_role
  );
$$;

revoke all on function public.has_role(uuid, text) from public;
grant execute on function public.has_role(uuid, text) to authenticated, service_role;

create policy "users_read_own_roles"
  on public.user_roles
  for select
  to authenticated
  using (auth.uid() = user_id or public.has_role(auth.uid(), 'admin'));

create policy "only_admin_or_service_manages_roles"
  on public.user_roles
  for all
  to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- ============================================================================
-- 3. PROFILES (RESPONDENT & RESEARCHER)
--    Separate pseudonym_id from auth user_id.
--    Age during MVP mock phase is strictly marked 'self_declared'.
-- ============================================================================
create table if not exists public.respondent_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  pseudonym_id uuid unique default gen_random_uuid(),
  display_alias text null,
  onboarding_step text not null default 'welcome',
  onboarding_completed_at timestamptz null,
  birth_year integer null check (birth_year is null or (birth_year >= 1900 and birth_year <= extract(year from now())::int)),
  age_confirmed_18_plus boolean not null default false,
  age_verification_source text not null default 'self_declared'
    check (age_verification_source in ('self_declared', 'provider_kyc')),
  gender text null,
  region text null,
  province text null,
  education_level text null,
  occupations text[] not null default '{}',
  income_range text null,
  interests text[] not null default '{}',
  profile_source text not null default 'self_reported'
    check (profile_source in ('self_reported', 'verified', 'inferred')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.respondent_profiles enable row level security;

create policy "respondent_reads_own_profile"
  on public.respondent_profiles
  for select
  to authenticated
  using (auth.uid() = user_id or public.has_role(auth.uid(), 'admin'));

create policy "respondent_inserts_own_profile"
  on public.respondent_profiles
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and age_verification_source = 'self_declared'
  );

create policy "respondent_updates_own_profile"
  on public.respondent_profiles
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and age_verification_source = 'self_declared'
  );

create table if not exists public.researcher_profiles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references auth.users (id) on delete cascade,
  display_name text not null default '',
  researcher_type text not null default 'student'
    check (researcher_type in ('student', 'lecturer', 'academic_researcher', 'business', 'marketing_team', 'other')),
  institution_name text null,
  institution_verification_status text not null default 'unverified'
    check (institution_verification_status in ('unverified', 'pending', 'verified', 'rejected')),
  research_categories text[] not null default '{}',
  bio text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.researcher_profiles enable row level security;

create policy "researcher_reads_own_profile"
  on public.researcher_profiles
  for select
  to authenticated
  using (auth.uid() = user_id or public.has_role(auth.uid(), 'admin'));

create policy "researcher_inserts_own_profile"
  on public.researcher_profiles
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and institution_verification_status = 'unverified'
  );

create policy "researcher_updates_own_profile"
  on public.researcher_profiles
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and institution_verification_status = 'unverified'
  );

-- ============================================================================
-- 4. SYSTEM CONFIGS & ETHICS POLICIES (NO HARD-CODED BUSINESS NUMBERS)
-- ============================================================================
create table if not exists public.system_configs (
  key text primary key,
  value_json jsonb not null,
  version integer not null default 1,
  description text not null default '',
  updated_by uuid null references auth.users (id) on delete set null,
  reason text not null default 'initial_seed',
  updated_at timestamptz not null default now()
);

alter table public.system_configs enable row level security;

create policy "authenticated_reads_system_configs"
  on public.system_configs
  for select
  to authenticated
  using (true);

create policy "only_admin_updates_system_configs"
  on public.system_configs
  for all
  to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

create table if not exists public.ethics_policies (
  category text primary key,
  label_th text not null,
  label_en text not null,
  requires_ec_irb boolean not null default false,
  required_doc_types text[] not null default '{}',
  is_blocked_in_mvp boolean not null default false,
  effective_from timestamptz not null default now(),
  updated_by uuid null references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.ethics_policies enable row level security;

create policy "authenticated_reads_ethics_policies"
  on public.ethics_policies
  for select
  to authenticated
  using (true);

create policy "only_admin_manages_ethics_policies"
  on public.ethics_policies
  for all
  to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- ============================================================================
-- 5. APPEND-ONLY AUDIT LOGS
-- ============================================================================
create table if not exists public.audit_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid null references auth.users (id) on delete set null,
  actor_role text not null,
  action text not null,
  entity_type text not null,
  entity_id text not null,
  before_json jsonb null,
  after_json jsonb null,
  created_at timestamptz not null default now()
);

alter table public.audit_logs enable row level security;

create policy "admin_or_ethics_reads_audit_logs"
  on public.audit_logs
  for select
  to authenticated
  using (
    public.has_role(auth.uid(), 'admin')
    or (public.has_role(auth.uid(), 'ethics_reviewer') and entity_type in ('ethics_document', 'ethics_review', 'ethics_policy'))
  );

create or replace function public.prevent_audit_log_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'audit_logs is append-only; UPDATE and DELETE are forbidden';
end;
$$;

drop trigger if exists trg_audit_logs_immutable on public.audit_logs;
create trigger trg_audit_logs_immutable
  before update or delete on public.audit_logs
  for each row execute function public.prevent_audit_log_mutation();

-- ============================================================================
-- 6. PDPA RIGHT TO ERASURE REQUESTS (3-TIER + PRE-ERASURE GATE)
-- ============================================================================
create table if not exists public.erasure_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid null references auth.users (id) on delete set null,
  status text not null default 'REQUESTED'
    check (status in ('REQUESTED', 'PENDING_OBLIGATIONS', 'PROCESSING', 'COMPLETED', 'PARTIALLY_RETAINED_LEGAL')),
  blocking_reasons text[] not null default '{}',
  identity_erased_at timestamptz null,
  responses_anonymized_at timestamptz null,
  ledger_retention_basis text null,
  ledger_retention_until timestamptz null,
  handled_by uuid null references auth.users (id) on delete set null,
  notes text null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.erasure_requests enable row level security;

create policy "user_reads_own_erasure_requests"
  on public.erasure_requests
  for select
  to authenticated
  using (auth.uid() = user_id or public.has_role(auth.uid(), 'admin'));

create policy "user_creates_own_erasure_request"
  on public.erasure_requests
  for insert
  to authenticated
  with check (auth.uid() = user_id and status = 'REQUESTED');

create policy "only_admin_updates_erasure_requests"
  on public.erasure_requests
  for update
  to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

-- ============================================================================
-- 7. INITIAL SEED DATA (CONFIGURABLE HYPOTHESES — NOT HARD-CODED IN LOGIC)
-- ============================================================================
insert into public.system_configs (key, value_json, description) values
  ('require_admin_review_all_projects', 'true'::jsonb, 'Closed Beta: every project must pass Admin Review before publish'),
  ('default_reward_satang', '2000'::jsonb, 'Experimental default respondent reward (20.00 THB)'),
  ('platform_fee_bps', '3500'::jsonb, 'Experimental platform fee added on top of reward in basis points (3500 = 35%)'),
  ('withdrawal_fee_satang', '500'::jsonb, 'Experimental withdrawal fee (5.00 THB)'),
  ('min_withdrawal_satang', '0'::jsonb, 'Minimum withdrawal amount (not enforced in sandbox MVP)'),
  ('quota_reservation_minutes', '30'::jsonb, 'Minutes a respondent quota slot is reserved before auto-release'),
  ('quality_review_window_hours', '48'::jsonb, 'Hours after submit during which flags may be raised before reward settles'),
  ('appeal_window_hours', '72'::jsonb, 'Hours after rejection notification during which respondent may appeal'),
  ('ai_max_reviews_per_project', '5'::jsonb, 'Max AI advisory review calls per project'),
  ('minimum_respondent_age', '18'::jsonb, 'Minimum self-declared respondent age allowed in MVP')
on conflict (key) do nothing;

insert into public.ethics_policies (category, label_th, label_en, requires_ec_irb, required_doc_types, is_blocked_in_mvp) values
  ('general_low_risk', 'แบบสอบถามทั่วไปความเสี่ยงต่ำ', 'General Low-Risk Survey', false, '{}', false),
  ('academic_research', 'งานวิจัยทางวิชาการ', 'Academic Research', true, array['approval_or_exemption_letter', 'participant_info_sheet', 'consent_form'], false),
  ('consumer_behavior', 'วิจัยพฤติกรรมผู้บริโภค', 'Consumer Behavior Research', false, '{}', false),
  ('market_research', 'วิจัยตลาด', 'Market Research', false, '{}', false),
  ('customer_satisfaction', 'สำรวจความพึงพอใจลูกค้า', 'Customer Satisfaction Survey', false, '{}', false),
  ('clinical_trial', 'การทดลองทางคลินิก/การแพทย์', 'Clinical Trial', true, '{}', true),
  ('sensitive_health', 'ข้อมูลสุขภาพ/ความอ่อนไหวสูง', 'Sensitive Health Data', true, '{}', true),
  ('mental_health_trauma', 'สุขภาพจิต/ความรุนแรง', 'Mental Health / Trauma', true, '{}', true),
  ('minors_vulnerable', 'ผู้เยาว์หรือกลุ่มเปราะบาง', 'Minors / Vulnerable Groups', true, '{}', true),
  ('deception_high_risk', 'การหลอกลวงผู้เข้าร่วม/ความเสี่ยงสูง', 'Deception / High Safety Risk', true, '{}', true)
on conflict (category) do nothing;
