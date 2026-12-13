-- TobDee Phase 1 + Full Platform Compatibility SQL
-- Run this AFTER supabase/migrations/full_platform/20261213000001_step1_foundation.sql .. 05
-- so both Phase 1 (/login, /choose-role, /respondent, /researcher) and /api/v1/* work together.

create table if not exists public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(trim(display_name)) between 2 and 100),
  status text not null default 'active' check (status in ('active', 'suspended', 'closed')),
  accepted_terms_version text,
  accepted_terms_at timestamptz,
  acknowledged_privacy_version text,
  acknowledged_privacy_at timestamptz,
  marketing_opt_in boolean not null default false,
  is_demo_account boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.users enable row level security;

drop policy if exists "users_read_own_row" on public.users;
create policy "users_read_own_row"
  on public.users
  for select
  to authenticated
  using (auth.uid() = id or public.has_role(auth.uid(), 'admin'));

drop policy if exists "users_insert_own_row" on public.users;
create policy "users_insert_own_row"
  on public.users
  for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "users_update_own_row" on public.users;
create policy "users_update_own_row"
  on public.users
  for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

drop policy if exists "users_self_assign_safe_roles" on public.user_roles;
create policy "users_self_assign_safe_roles"
  on public.user_roles
  for insert
  to authenticated
  with check (
    auth.uid() = user_id
    and role in ('respondent', 'researcher')
  );

alter table public.respondent_profiles
  add column if not exists age_band text,
  add column if not exists occupation text,
  add column if not exists education text,
  add column if not exists income_band text,
  add column if not exists is_18_plus_declared boolean not null default false;

create table if not exists public.identity_verifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  provider text not null default 'not_configured',
  provider_ref text,
  environment text not null default 'local' check (environment in ('local', 'sandbox', 'production')),
  status text not null default 'unverified'
    check (status in ('unverified', 'pending', 'verified', 'failed', 'expired', 'manual_review')),
  verified_at timestamptz,
  expires_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.identity_verifications enable row level security;

drop policy if exists "users_read_own_identity_verifications" on public.identity_verifications;
create policy "users_read_own_identity_verifications"
  on public.identity_verifications
  for select
  to authenticated
  using (auth.uid() = user_id or public.has_role(auth.uid(), 'admin'));

alter table public.audit_logs
  alter column actor_role set default 'system',
  alter column entity_type set default 'system',
  alter column entity_id set default '',
  add column if not exists resource_type text,
  add column if not exists resource_id text,
  add column if not exists outcome text,
  add column if not exists metadata_json jsonb not null default '{}'::jsonb;
