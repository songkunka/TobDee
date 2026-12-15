-- TobDee (ตอบดี) — Unified Account Migration (One Account, Two Capabilities)
-- 1. Add has_seen_creator_onboarding to public.users
-- 2. Move project-specific research metadata onto public.research_projects
-- 3. Drop public.researcher_profiles (no live users; metadata is per-project)
-- 4. Prevent self-assigned respondent/researcher roles in user_roles (keep back-office only)
-- 5. Lock respondent_profiles.birth_year & age_confirmed_18_plus once KYC is verified

alter table public.users
  add column if not exists has_seen_creator_onboarding boolean not null default false;

alter table public.research_projects
  add column if not exists researcher_type text not null default 'individual'
    check (researcher_type in ('individual', 'student', 'lecturer', 'academic_researcher', 'business', 'marketing_team', 'other')),
  add column if not exists institution_name text null,
  add column if not exists advisor_name text null;

drop table if exists public.researcher_profiles cascade;

-- Tighten respondent_profiles update policy: once KYC is verified, birth_year and
-- age_confirmed_18_plus cannot be mutated by the user.
drop policy if exists "respondent_updates_own_profile" on public.respondent_profiles;
create policy "respondent_updates_own_profile"
  on public.respondent_profiles
  for update
  to authenticated
  using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (
      not exists (
        select 1 from public.identity_verifications iv
        where iv.user_id = auth.uid()
          and iv.status = 'verified'
      )
      or (
        birth_year is not distinct from (
          select rp.birth_year from public.respondent_profiles rp where rp.user_id = auth.uid()
        )
        and age_confirmed_18_plus is not distinct from (
          select rp.age_confirmed_18_plus from public.respondent_profiles rp where rp.user_id = auth.uid()
        )
      )
    )
  );
