-- TobDee (ตอบดี) — Step 4 Researcher Core Migration
-- Projects, Survey Versioning, Logical-Survey Deduplication, Targeting,
-- Atomic Quota Reservation, and Idempotent Expired-Reservation Release.

-- ============================================================================
-- 1. RESEARCH PROJECTS & LOGICAL SURVEYS
-- ============================================================================
create table if not exists public.research_projects (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete restrict,
  title text not null check (char_length(trim(title)) between 3 and 200),
  description text not null default '',
  objective text not null default '',
  category text not null references public.ethics_policies (category),
  status text not null default 'DRAFT'
    check (status in (
      'DRAFT',
      'AI_SCREENING',
      'NEEDS_ETHICS_REVIEW',
      'WAITING_FOR_DOCUMENTS',
      'DOCUMENT_REVIEW',
      'ADMIN_REVIEW',
      'NEEDS_REVISION',
      'FUNDING_REQUIRED',
      'READY_TO_PUBLISH',
      'PUBLISHED',
      'PAUSED',
      'CLOSED',
      'REJECTED',
      'EXPIRED'
    )),
  is_first_project boolean not null default false,
  risk_level text not null default 'unassessed'
    check (risk_level in ('unassessed', 'low', 'medium', 'high', 'critical')),
  requires_ethics_approval boolean not null default false,
  published_at timestamptz null,
  closed_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.surveys (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null unique references public.research_projects (id) on delete cascade,
  allow_multiple_responses boolean not null default false,
  max_responses_per_respondent integer not null default 1 check (max_responses_per_respondent >= 1),
  response_cooldown_hours integer null check (response_cooldown_hours is null or response_cooldown_hours >= 0),
  start_at timestamptz null,
  end_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- 2. SURVEY VERSIONS, SECTIONS, QUESTIONS & OPTIONS
--    Published/locked versions MUST NOT be mutated in place.
--    Reward and Platform Fee snapshots are stored separately in BIGINT satang.
-- ============================================================================
create table if not exists public.survey_versions (
  id uuid primary key default gen_random_uuid(),
  survey_id uuid not null references public.surveys (id) on delete cascade,
  version_number integer not null check (version_number >= 1),
  status text not null default 'DRAFT' check (status in ('DRAFT', 'LOCKED', 'PUBLISHED', 'ARCHIVED')),
  consent_version text not null default '1.0',
  consent_content_snapshot text not null default '',
  estimated_minutes integer not null default 5 check (estimated_minutes between 1 and 180),
  currency text not null default 'THB' check (currency = 'THB'),
  reward_satang_snapshot bigint not null check (reward_satang_snapshot >= 0),
  platform_fee_bps_snapshot integer not null check (platform_fee_bps_snapshot between 0 and 10000),
  platform_fee_satang_snapshot bigint not null check (platform_fee_satang_snapshot >= 0),
  total_cost_per_response_satang bigint not null
    check (total_cost_per_response_satang = reward_satang_snapshot + platform_fee_satang_snapshot),
  is_locked boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (survey_id, version_number)
);

create table if not exists public.survey_sections (
  id uuid primary key default gen_random_uuid(),
  survey_version_id uuid not null references public.survey_versions (id) on delete cascade,
  title text not null,
  description text not null default '',
  sort_order integer not null default 0
);

create table if not exists public.questions (
  id uuid primary key default gen_random_uuid(),
  section_id uuid not null references public.survey_sections (id) on delete cascade,
  question_type text not null check (question_type in (
    'short_text',
    'long_text',
    'single_choice',
    'multiple_choice',
    'rating',
    'number',
    'date',
    'yes_no'
  )),
  text text not null,
  description text not null default '',
  is_required boolean not null default true,
  is_screening boolean not null default false,
  randomize_options boolean not null default false,
  config_json jsonb not null default '{}'::jsonb,
  sort_order integer not null default 0
);

create table if not exists public.question_options (
  id uuid primary key default gen_random_uuid(),
  question_id uuid not null references public.questions (id) on delete cascade,
  label text not null,
  value text not null,
  sort_order integer not null default 0
);

-- ============================================================================
-- 3. TARGETING & QUOTAS
-- ============================================================================
create table if not exists public.target_criteria (
  id uuid primary key default gen_random_uuid(),
  survey_version_id uuid not null unique references public.survey_versions (id) on delete cascade,
  criteria_json jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.quotas (
  id uuid primary key default gen_random_uuid(),
  survey_version_id uuid not null references public.survey_versions (id) on delete cascade,
  label text not null,
  criteria_json jsonb not null default '{}'::jsonb,
  target_count integer not null check (target_count >= 1),
  reserved_count integer not null default 0 check (reserved_count >= 0),
  completed_count integer not null default 0 check (completed_count >= 0),
  check (reserved_count + completed_count <= target_count),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- 4. PARTICIPANT CONSENTS & SURVEY RESPONSES (LOGICAL-SURVEY DEDUP)
-- ============================================================================
create table if not exists public.participant_consents (
  id uuid primary key default gen_random_uuid(),
  survey_version_id uuid not null references public.survey_versions (id) on delete restrict,
  pseudonym_id uuid null references public.respondent_profiles (pseudonym_id) on delete set null,
  consent_version text not null,
  accepted_at timestamptz not null default now(),
  withdrawn_at timestamptz null
);

create table if not exists public.survey_responses (
  id uuid primary key default gen_random_uuid(),
  survey_id uuid not null references public.surveys (id) on delete restrict,
  survey_version_id uuid not null references public.survey_versions (id) on delete restrict,
  pseudonym_id uuid null references public.respondent_profiles (pseudonym_id) on delete set null,
  data_identifiability_state text not null default 'pseudonymized'
    check (data_identifiability_state in ('pseudonymized', 'anonymized')),
  quota_id uuid not null references public.quotas (id) on delete restrict,
  attempt_number integer not null default 1 check (attempt_number >= 1),
  status text not null default 'STARTED'
    check (status in (
      'STARTED',
      'EXPIRED',
      'SUBMITTED',
      'PENDING_REVIEW',
      'UNDER_REVIEW',
      'APPROVED',
      'REJECTED_APPEALABLE',
      'APPEAL_OPEN',
      'REJECTED_FINAL',
      'WITHDRAWN'
    )),
  started_at timestamptz not null default now(),
  reservation_expires_at timestamptz not null,
  reservation_released_at timestamptz null,
  submitted_at timestamptz null,
  quality_review_ends_at timestamptz null,
  duration_seconds integer null check (duration_seconds is null or duration_seconds >= 0),
  quality_score numeric(5, 2) null,
  reject_reason_code text null,
  reject_note text null,
  rejected_notified_at timestamptz null,
  appeal_deadline_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Architecture v2 Refinement 6.1: prevent duplicate responses across versions of the SAME logical survey.
create unique index if not exists uq_single_survey_response
  on public.survey_responses (survey_id, pseudonym_id)
  where attempt_number = 1 and pseudonym_id is not null;

create unique index if not exists uq_survey_response_attempt
  on public.survey_responses (survey_id, pseudonym_id, attempt_number)
  where pseudonym_id is not null;

create index if not exists idx_survey_responses_expired_reservations
  on public.survey_responses (status, reservation_expires_at)
  where status = 'STARTED' and reservation_released_at is null;

-- ============================================================================
-- 5. ATOMIC QUOTA RELEASE & RESERVATION RPCs
--    Prevent oversampling and double-release under concurrent traffic.
-- ============================================================================
create or replace function public.release_expired_quota_reservations()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_released_count integer := 0;
  v_row record;
begin
  for v_row in
    select id, quota_id
    from public.survey_responses
    where status = 'STARTED'
      and reservation_expires_at < now()
      and reservation_released_at is null
    for update skip locked
  loop
    update public.survey_responses
    set status = 'EXPIRED',
        reservation_released_at = now(),
        updated_at = now()
    where id = v_row.id
      and reservation_released_at is null;

    if found then
      update public.quotas
      set reserved_count = greatest(0, reserved_count - 1),
          updated_at = now()
      where id = v_row.quota_id;

      v_released_count := v_released_count + 1;
    end if;
  end loop;

  return v_released_count;
end;
$$;

revoke all on function public.release_expired_quota_reservations() from public, anon, authenticated;
grant execute on function public.release_expired_quota_reservations() to service_role;

create or replace function public.reserve_quota_slot(
  p_survey_id uuid,
  p_survey_version_id uuid,
  p_quota_id uuid,
  p_pseudonym_id uuid,
  p_attempt_number integer default 1
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reservation_minutes integer := 30;
  v_quota record;
  v_response_id uuid;
begin
  -- Lazy sweep of expired reservations before attempting to reserve.
  perform public.release_expired_quota_reservations();

  select coalesce((value_json)::int, 30)
  into v_reservation_minutes
  from public.system_configs
  where key = 'quota_reservation_minutes';

  -- Lock quota row to prevent oversampling race conditions.
  select id, target_count, reserved_count, completed_count
  into v_quota
  from public.quotas
  where id = p_quota_id
    and survey_version_id = p_survey_version_id
  for update;

  if not found then
    raise exception 'ERR_NOT_FOUND: quota not found';
  end if;

  if (v_quota.reserved_count + v_quota.completed_count) >= v_quota.target_count then
    raise exception 'ERR_QUOTA_FULL: quota is full';
  end if;

  insert into public.survey_responses (
    survey_id,
    survey_version_id,
    pseudonym_id,
    quota_id,
    attempt_number,
    status,
    reservation_expires_at
  ) values (
    p_survey_id,
    p_survey_version_id,
    p_pseudonym_id,
    p_quota_id,
    p_attempt_number,
    'STARTED',
    now() + make_interval(mins => v_reservation_minutes)
  )
  returning id into v_response_id;

  update public.quotas
  set reserved_count = reserved_count + 1,
      updated_at = now()
  where id = p_quota_id;

  return v_response_id;
end;
$$;

revoke all on function public.reserve_quota_slot(uuid, uuid, uuid, uuid, integer) from public, anon, authenticated;
grant execute on function public.reserve_quota_slot(uuid, uuid, uuid, uuid, integer) to service_role;

-- ============================================================================
-- 6. ROW LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.research_projects enable row level security;
alter table public.surveys enable row level security;
alter table public.survey_versions enable row level security;
alter table public.survey_sections enable row level security;
alter table public.questions enable row level security;
alter table public.question_options enable row level security;
alter table public.target_criteria enable row level security;
alter table public.quotas enable row level security;
alter table public.participant_consents enable row level security;
alter table public.survey_responses enable row level security;

create policy "owner_or_admin_projects"
  on public.research_projects
  for all
  to authenticated
  using (auth.uid() = owner_id or public.has_role(auth.uid(), 'admin'))
  with check (auth.uid() = owner_id or public.has_role(auth.uid(), 'admin'));

create policy "owner_or_admin_surveys"
  on public.surveys
  for all
  to authenticated
  using (
    exists (
      select 1 from public.research_projects rp
      where rp.id = project_id
        and (rp.owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'))
    )
  )
  with check (
    exists (
      select 1 from public.research_projects rp
      where rp.id = project_id
        and (rp.owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'))
    )
  );

create policy "owner_or_admin_survey_versions"
  on public.survey_versions
  for all
  to authenticated
  using (
    exists (
      select 1 from public.surveys s
      join public.research_projects rp on rp.id = s.project_id
      where s.id = survey_id
        and (rp.owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'))
    )
  )
  with check (
    exists (
      select 1 from public.surveys s
      join public.research_projects rp on rp.id = s.project_id
      where s.id = survey_id
        and (rp.owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'))
    )
  );

create policy "owner_or_admin_sections"
  on public.survey_sections
  for all
  to authenticated
  using (
    exists (
      select 1 from public.survey_versions sv
      join public.surveys s on s.id = sv.survey_id
      join public.research_projects rp on rp.id = s.project_id
      where sv.id = survey_version_id
        and (rp.owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'))
    )
  )
  with check (
    exists (
      select 1 from public.survey_versions sv
      join public.surveys s on s.id = sv.survey_id
      join public.research_projects rp on rp.id = s.project_id
      where sv.id = survey_version_id
        and (rp.owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'))
    )
  );

create policy "owner_or_admin_questions"
  on public.questions
  for all
  to authenticated
  using (
    exists (
      select 1 from public.survey_sections sec
      join public.survey_versions sv on sv.id = sec.survey_version_id
      join public.surveys s on s.id = sv.survey_id
      join public.research_projects rp on rp.id = s.project_id
      where sec.id = section_id
        and (rp.owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'))
    )
  )
  with check (
    exists (
      select 1 from public.survey_sections sec
      join public.survey_versions sv on sv.id = sec.survey_version_id
      join public.surveys s on s.id = sv.survey_id
      join public.research_projects rp on rp.id = s.project_id
      where sec.id = section_id
        and (rp.owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'))
    )
  );

create policy "owner_or_admin_options"
  on public.question_options
  for all
  to authenticated
  using (
    exists (
      select 1 from public.questions q
      join public.survey_sections sec on sec.id = q.section_id
      join public.survey_versions sv on sv.id = sec.survey_version_id
      join public.surveys s on s.id = sv.survey_id
      join public.research_projects rp on rp.id = s.project_id
      where q.id = question_id
        and (rp.owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'))
    )
  )
  with check (
    exists (
      select 1 from public.questions q
      join public.survey_sections sec on sec.id = q.section_id
      join public.survey_versions sv on sv.id = sec.survey_version_id
      join public.surveys s on s.id = sv.survey_id
      join public.research_projects rp on rp.id = s.project_id
      where q.id = question_id
        and (rp.owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'))
    )
  );

create policy "owner_or_admin_target_criteria"
  on public.target_criteria
  for all
  to authenticated
  using (
    exists (
      select 1 from public.survey_versions sv
      join public.surveys s on s.id = sv.survey_id
      join public.research_projects rp on rp.id = s.project_id
      where sv.id = survey_version_id
        and (rp.owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'))
    )
  )
  with check (
    exists (
      select 1 from public.survey_versions sv
      join public.surveys s on s.id = sv.survey_id
      join public.research_projects rp on rp.id = s.project_id
      where sv.id = survey_version_id
        and (rp.owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'))
    )
  );

create policy "owner_or_admin_quotas"
  on public.quotas
  for all
  to authenticated
  using (
    exists (
      select 1 from public.survey_versions sv
      join public.surveys s on s.id = sv.survey_id
      join public.research_projects rp on rp.id = s.project_id
      where sv.id = survey_version_id
        and (rp.owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'))
    )
  )
  with check (
    exists (
      select 1 from public.survey_versions sv
      join public.surveys s on s.id = sv.survey_id
      join public.research_projects rp on rp.id = s.project_id
      where sv.id = survey_version_id
        and (rp.owner_id = auth.uid() or public.has_role(auth.uid(), 'admin'))
    )
  );

create policy "respondent_or_admin_consents"
  on public.participant_consents
  for select
  to authenticated
  using (
    public.has_role(auth.uid(), 'admin')
    or exists (
      select 1 from public.respondent_profiles rp
      where rp.user_id = auth.uid() and rp.pseudonym_id = participant_consents.pseudonym_id
    )
  );

create policy "respondent_or_admin_responses"
  on public.survey_responses
  for select
  to authenticated
  using (
    public.has_role(auth.uid(), 'admin')
    or exists (
      select 1 from public.respondent_profiles rp
      where rp.user_id = auth.uid() and rp.pseudonym_id = survey_responses.pseudonym_id
    )
  );
