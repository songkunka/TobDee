-- TobDee (ตอบดี) — Step 5 AI Advisory Review, Ethics Docs & Closed Beta Publish Gate Migration

-- ============================================================================
-- 1. AI ADVISORY REVIEWS (NEVER ETHICS APPROVAL)
-- ============================================================================
create table if not exists public.ai_reviews (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.research_projects (id) on delete cascade,
  survey_version_id uuid not null references public.survey_versions (id) on delete cascade,
  review_type text not null check (review_type in ('questionnaire', 'ethics')),
  provider text not null,
  model text not null,
  prompt_version text not null,
  output_json jsonb not null,
  status text not null default 'COMPLETED' check (status in ('COMPLETED', 'FAILED_FALLBACK')),
  is_ethics_approval boolean not null default false check (is_ethics_approval = false),
  can_decide_ethics boolean not null default false check (can_decide_ethics = false),
  is_mock boolean not null default true,
  created_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now()
);

create table if not exists public.ai_review_decisions (
  id uuid primary key default gen_random_uuid(),
  ai_review_id uuid not null references public.ai_reviews (id) on delete cascade,
  finding_id text not null,
  decision text not null check (decision in ('accept', 'dismiss', 'edit')),
  decided_by uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (ai_review_id, finding_id, decided_by)
);

-- ============================================================================
-- 2. ETHICS ASSESSMENTS, PRIVATE DOCUMENTS & HUMAN REVIEWS
--    AI only flags risks; Policy (ethics_policies) & Humans decide EC/IRB.
-- ============================================================================
create table if not exists public.ethics_assessments (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.research_projects (id) on delete cascade,
  survey_version_id uuid not null references public.survey_versions (id) on delete cascade,
  triage_category text not null,
  risk_level text not null check (risk_level in ('low', 'medium', 'high', 'critical')),
  blocked_category_flag boolean not null default false,
  disclaimer_acknowledged_at timestamptz null,
  created_at timestamptz not null default now()
);

create table if not exists public.ethics_documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.research_projects (id) on delete cascade,
  doc_type text not null,
  storage_path text not null,
  institution text null,
  reference_number text null,
  approval_date date null,
  expiry_date date null,
  approved_version_id uuid null references public.survey_versions (id) on delete set null,
  mime_type text not null check (mime_type in ('application/pdf', 'image/png', 'image/jpeg')),
  size_bytes integer not null check (size_bytes > 0 and size_bytes <= 10485760),
  uploaded_by uuid not null references auth.users (id) on delete restrict,
  status text not null default 'UPLOADED'
    check (status in ('UPLOADED', 'VERIFIED', 'NEEDS_REVISION', 'EXPIRED', 'REJECTED')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ethics_reviews (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.research_projects (id) on delete cascade,
  survey_version_id uuid not null references public.survey_versions (id) on delete cascade,
  reviewer_id uuid not null references auth.users (id) on delete restrict,
  decision text not null check (decision in ('APPROVED', 'NEEDS_REVISION', 'REJECTED')),
  reason text not null default '',
  checklist_json jsonb not null default '{}'::jsonb,
  expiry_date date null,
  created_at timestamptz not null default now()
);

create table if not exists public.admin_project_reviews (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.research_projects (id) on delete cascade,
  survey_version_id uuid not null references public.survey_versions (id) on delete cascade,
  admin_id uuid not null references auth.users (id) on delete restrict,
  decision text not null check (decision in ('APPROVED_FOR_PLATFORM', 'NEEDS_REVISION', 'REJECTED')),
  reason text not null default '',
  created_at timestamptz not null default now()
);

-- ============================================================================
-- 3. ROW LEVEL SECURITY (RLS)
-- ============================================================================
alter table public.ai_reviews enable row level security;
alter table public.ai_review_decisions enable row level security;
alter table public.ethics_assessments enable row level security;
alter table public.ethics_documents enable row level security;
alter table public.ethics_reviews enable row level security;
alter table public.admin_project_reviews enable row level security;

create policy "owner_or_reviewer_ai_reviews"
  on public.ai_reviews
  for all
  to authenticated
  using (
    public.has_role(auth.uid(), 'admin')
    or public.has_role(auth.uid(), 'ethics_reviewer')
    or exists (
      select 1 from public.research_projects rp
      where rp.id = project_id and rp.owner_id = auth.uid()
    )
  )
  with check (
    exists (
      select 1 from public.research_projects rp
      where rp.id = project_id and rp.owner_id = auth.uid()
    )
    and is_ethics_approval = false
    and can_decide_ethics = false
  );

create policy "owner_or_admin_ai_review_decisions"
  on public.ai_review_decisions
  for all
  to authenticated
  using (
    auth.uid() = decided_by
    or public.has_role(auth.uid(), 'admin')
  )
  with check (auth.uid() = decided_by);

create policy "owner_or_reviewer_ethics_assessments"
  on public.ethics_assessments
  for select
  to authenticated
  using (
    public.has_role(auth.uid(), 'admin')
    or public.has_role(auth.uid(), 'ethics_reviewer')
    or exists (
      select 1 from public.research_projects rp
      where rp.id = project_id and rp.owner_id = auth.uid()
    )
  );

create policy "owner_uploads_or_reviewer_reads_ethics_docs"
  on public.ethics_documents
  for select
  to authenticated
  using (
    public.has_role(auth.uid(), 'admin')
    or public.has_role(auth.uid(), 'ethics_reviewer')
    or exists (
      select 1 from public.research_projects rp
      where rp.id = project_id and rp.owner_id = auth.uid()
    )
  );

create policy "owner_inserts_ethics_docs"
  on public.ethics_documents
  for insert
  to authenticated
  with check (
    auth.uid() = uploaded_by
    and exists (
      select 1 from public.research_projects rp
      where rp.id = project_id and rp.owner_id = auth.uid()
    )
  );

create policy "reviewer_or_owner_reads_ethics_reviews"
  on public.ethics_reviews
  for select
  to authenticated
  using (
    public.has_role(auth.uid(), 'admin')
    or public.has_role(auth.uid(), 'ethics_reviewer')
    or exists (
      select 1 from public.research_projects rp
      where rp.id = project_id and rp.owner_id = auth.uid()
    )
  );

create policy "only_reviewer_inserts_ethics_reviews"
  on public.ethics_reviews
  for insert
  to authenticated
  with check (
    public.has_role(auth.uid(), 'admin')
    or public.has_role(auth.uid(), 'ethics_reviewer')
  );

create policy "owner_or_admin_reads_admin_project_reviews"
  on public.admin_project_reviews
  for select
  to authenticated
  using (
    public.has_role(auth.uid(), 'admin')
    or exists (
      select 1 from public.research_projects rp
      where rp.id = project_id and rp.owner_id = auth.uid()
    )
  );

create policy "only_admin_inserts_admin_project_reviews"
  on public.admin_project_reviews
  for insert
  to authenticated
  with check (public.has_role(auth.uid(), 'admin'));
