-- TobDee (ตอบดี) — Forward-Only Migration:
-- 1. Project Refund Requests table + indexes + strict RLS (owner/finance SELECT only, service_role write)
-- 2. Align minimum_respondent_age system config to 20 years old (Thai legal majority)

-- ============================================================================
-- 1. PROJECT REFUND REQUESTS TABLE
-- ============================================================================
create table if not exists public.project_refund_requests (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.research_projects (id) on delete restrict,
  requester_user_id uuid not null references auth.users (id) on delete restrict,
  amount_satang bigint not null check (amount_satang > 0),
  status text not null default 'REQUESTED'
    check (status in ('REQUESTED', 'APPROVED', 'PROCESSING', 'COMPLETED', 'REJECTED', 'CANCELLED')),
  reason text not null,
  destination_note text null,
  idempotency_key text not null unique,
  transfer_ref text null,
  rejection_reason text null,
  decided_by uuid null references auth.users (id) on delete set null,
  decided_at timestamptz null,
  ledger_tx_id uuid null references public.ledger_transactions (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_project_refund_requests_project_created
  on public.project_refund_requests (project_id, created_at desc);

create index if not exists idx_project_refund_requests_status_created
  on public.project_refund_requests (status, created_at asc);

-- Prevent concurrent duplicate open refund requests for the same project.
create unique index if not exists uq_project_refund_requests_active_per_project
  on public.project_refund_requests (project_id)
  where status in ('REQUESTED', 'APPROVED', 'PROCESSING');

alter table public.project_refund_requests enable row level security;

revoke insert, update, delete on public.project_refund_requests from anon, authenticated;
grant select on public.project_refund_requests to authenticated;
grant all on public.project_refund_requests to service_role;

drop policy if exists "owner_or_finance_reads_project_refund_requests"
  on public.project_refund_requests;

create policy "owner_or_finance_reads_project_refund_requests"
  on public.project_refund_requests
  for select
  to authenticated
  using (
    auth.uid() = requester_user_id
    or public.has_role(auth.uid(), 'admin')
    or public.has_role(auth.uid(), 'finance_operator')
    or exists (
      select 1
      from public.research_projects rp
      where rp.id = project_id
        and rp.owner_id = auth.uid()
    )
  );

-- ============================================================================
-- 2. ALIGN MINIMUM RESPONDENT AGE TO 20 YEARS OLD IN SYSTEM CONFIGS
-- ============================================================================
update public.system_configs
set value_json = '20'::jsonb,
    version = version + 1,
    description = 'Minimum respondent age aligned with Thai legal majority (20 years old)',
    reason = 'align_minimum_respondent_age_to_20',
    updated_at = now()
where key = 'minimum_respondent_age'
  and (
    jsonb_typeof(value_json) <> 'number'
    or (value_json #>> '{}')::integer < 20
  );

insert into public.system_configs (key, value_json, description, reason)
values (
  'minimum_respondent_age',
  '20'::jsonb,
  'Minimum respondent age aligned with Thai legal majority (20 years old)',
  'align_minimum_respondent_age_to_20'
)
on conflict (key) do nothing;
