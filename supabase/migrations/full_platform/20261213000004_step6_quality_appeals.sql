-- TobDee (ตอบดี) — Step 6 Respondent Answers, Quality Review Flags & Appeals Migration

create table if not exists public.response_answers (
  id uuid primary key default gen_random_uuid(),
  response_id uuid not null references public.survey_responses (id) on delete cascade,
  question_id uuid not null references public.questions (id) on delete restrict,
  answer_json jsonb not null,
  created_at timestamptz not null default now(),
  unique (response_id, question_id)
);

create table if not exists public.quality_flags (
  id uuid primary key default gen_random_uuid(),
  response_id uuid not null references public.survey_responses (id) on delete cascade,
  signal_type text not null,
  reason_code text not null check (reason_code in (
    'straight_lining',
    'contradictory_answers',
    'speeding_extreme',
    'off_topic_spam',
    'failed_screening',
    'duplicate_pattern'
  )),
  severity text not null default 'medium' check (severity in ('low', 'medium', 'high')),
  metadata_json jsonb not null default '{}'::jsonb,
  raised_by text not null check (raised_by in ('system', 'researcher', 'admin')),
  raised_by_user_id uuid null references auth.users (id) on delete set null,
  status text not null default 'OPEN' check (status in ('OPEN', 'CLEARED', 'CONFIRMED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.appeals (
  id uuid primary key default gen_random_uuid(),
  response_id uuid not null unique references public.survey_responses (id) on delete cascade,
  respondent_pseudonym_id uuid null references public.respondent_profiles (pseudonym_id) on delete set null,
  statement text not null check (char_length(trim(statement)) between 10 and 2000),
  status text not null default 'OPEN' check (status in ('OPEN', 'UPHELD', 'DENIED')),
  decided_by uuid null references auth.users (id) on delete set null,
  decision_note text null,
  decided_at timestamptz null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.response_answers enable row level security;
alter table public.quality_flags enable row level security;
alter table public.appeals enable row level security;

create policy "respondent_or_admin_reads_answers"
  on public.response_answers
  for select
  to authenticated
  using (
    public.has_role(auth.uid(), 'admin')
    or exists (
      select 1 from public.survey_responses sr
      join public.respondent_profiles rp on rp.pseudonym_id = sr.pseudonym_id
      where sr.id = response_id and rp.user_id = auth.uid()
    )
  );

create policy "respondent_inserts_own_answers"
  on public.response_answers
  for insert
  to authenticated
  with check (
    exists (
      select 1 from public.survey_responses sr
      join public.respondent_profiles rp on rp.pseudonym_id = sr.pseudonym_id
      where sr.id = response_id
        and rp.user_id = auth.uid()
        and sr.status = 'STARTED'
    )
  );

create policy "admin_or_owner_reads_quality_flags"
  on public.quality_flags
  for select
  to authenticated
  using (
    public.has_role(auth.uid(), 'admin')
    or auth.uid() = raised_by_user_id
    or exists (
      select 1 from public.survey_responses sr
      join public.respondent_profiles rp on rp.pseudonym_id = sr.pseudonym_id
      where sr.id = response_id and rp.user_id = auth.uid()
    )
  );

create policy "researcher_or_admin_raises_quality_flag"
  on public.quality_flags
  for insert
  to authenticated
  with check (
    (public.has_role(auth.uid(), 'admin') and raised_by = 'admin')
    or (
      raised_by = 'researcher'
      and raised_by_user_id = auth.uid()
      and exists (
        select 1 from public.survey_responses sr
        join public.surveys s on s.id = sr.survey_id
        join public.research_projects rp on rp.id = s.project_id
        where sr.id = response_id and rp.owner_id = auth.uid()
      )
    )
  );

create policy "respondent_or_admin_reads_appeals"
  on public.appeals
  for select
  to authenticated
  using (
    public.has_role(auth.uid(), 'admin')
    or exists (
      select 1 from public.respondent_profiles rp
      where rp.user_id = auth.uid() and rp.pseudonym_id = respondent_pseudonym_id
    )
  );

create policy "respondent_creates_own_appeal"
  on public.appeals
  for insert
  to authenticated
  with check (
    status = 'OPEN'
    and exists (
      select 1 from public.respondent_profiles rp
      where rp.user_id = auth.uid() and rp.pseudonym_id = respondent_pseudonym_id
    )
  );

create policy "only_admin_decides_appeals"
  on public.appeals
  for update
  to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));
