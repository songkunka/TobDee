-- ============================================================================
-- TobDee Group 1 Migration A: Real-Time In-App Notifications & Lifecycle Alerts
-- Applies safely to BOTH Staging and Production (zero DROP statements).
-- ============================================================================

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  category text not null check (category in (
    'reward',
    'quality',
    'appeal',
    'project',
    'withdrawal',
    'system'
  )),
  title text not null check (char_length(trim(title)) between 1 and 140),
  body text not null check (char_length(trim(body)) between 1 and 400),
  href text null,
  metadata_json jsonb not null default '{}'::jsonb,
  read_at timestamptz null,
  created_at timestamptz not null default now()
);

create index if not exists idx_notifications_user_created
  on public.notifications (user_id, created_at desc);

create index if not exists idx_notifications_user_unread
  on public.notifications (user_id)
  where read_at is null;

alter table public.notifications enable row level security;

revoke all on table public.notifications from public, anon, authenticated;
grant select on table public.notifications to authenticated;
grant update (read_at) on table public.notifications to authenticated;
grant all on table public.notifications to service_role;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'notifications'
      and policyname = 'user_reads_own_notifications'
  ) then
    create policy user_reads_own_notifications
      on public.notifications
      for select
      to authenticated
      using (auth.uid() = user_id);
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'notifications'
      and policyname = 'user_marks_own_notifications_read'
  ) then
    create policy user_marks_own_notifications_read
      on public.notifications
      for update
      to authenticated
      using (auth.uid() = user_id)
      with check (auth.uid() = user_id);
  end if;
end $$;

-- Enable Supabase Realtime INSERT events for live non-intrusive toast pop-ups.
do $$
begin
  alter publication supabase_realtime add table public.notifications;
exception
  when duplicate_object or undefined_object then
    null;
end $$;

-- Update lifecycle job RPC to also emit real-time reward notifications on auto-approval.
create or replace function public.run_marketplace_lifecycle_jobs(
  p_quality_window_hours integer default 48,
  p_ledger_mode text default 'sandbox'
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_window_hours integer := greatest(1, coalesce(p_quality_window_hours, 48));
  v_mode text := case when p_ledger_mode in ('sandbox', 'live') then p_ledger_mode else 'sandbox' end;
  v_expired_released integer := 0;
  v_auto_approved integer := 0;
  v_auto_finalized integer := 0;
  v_skipped_errors integer := 0;
  v_row record;
  v_entries jsonb;
begin
  v_expired_released := public.release_expired_quota_reservations();

  for v_row in
    select
      sr.id,
      sr.survey_id,
      sr.survey_version_id,
      sr.pseudonym_id,
      s.project_id,
      proj.title as project_title,
      sv.reward_satang_snapshot,
      sv.platform_fee_satang_snapshot,
      sv.total_cost_per_response_satang,
      rp.user_id as respondent_user_id
    from public.survey_responses sr
    join public.surveys s on s.id = sr.survey_id
    join public.research_projects proj on proj.id = s.project_id
    join public.survey_versions sv on sv.id = sr.survey_version_id
    left join public.respondent_profiles rp on rp.pseudonym_id = sr.pseudonym_id
    where sr.status in ('SUBMITTED', 'PENDING_REVIEW')
      and (
        (sr.quality_review_ends_at is not null and sr.quality_review_ends_at <= now())
        or (sr.submitted_at is not null and sr.submitted_at <= now() - make_interval(hours => v_window_hours))
      )
      and not exists (
        select 1
        from public.quality_flags qf
        where qf.response_id = sr.id
          and qf.status = 'OPEN'
      )
    order by coalesce(sr.quality_review_ends_at, sr.submitted_at) asc
    limit 200
    for update of sr skip locked
  loop
    begin
      update public.survey_responses
      set status = 'APPROVED',
          updated_at = now()
      where id = v_row.id
        and status in ('SUBMITTED', 'PENDING_REVIEW');

      if found then
        if v_row.project_id is not null
          and v_row.total_cost_per_response_satang > 0
          and (v_row.reward_satang_snapshot = 0 or v_row.respondent_user_id is not null)
        then
          v_entries := jsonb_build_array(
            jsonb_build_object(
              'account_type', 'project_reserved',
              'owner_type', 'project',
              'owner_id', v_row.project_id::text,
              'direction', 'DEBIT',
              'amount_satang', v_row.total_cost_per_response_satang
            )
          );

          if v_row.reward_satang_snapshot > 0 then
            v_entries := v_entries || jsonb_build_array(
              jsonb_build_object(
                'account_type', 'respondent_available',
                'owner_type', 'user',
                'owner_id', v_row.respondent_user_id::text,
                'direction', 'CREDIT',
                'amount_satang', v_row.reward_satang_snapshot
              )
            );
          end if;

          if v_row.platform_fee_satang_snapshot > 0 then
            v_entries := v_entries || jsonb_build_array(
              jsonb_build_object(
                'account_type', 'platform_revenue',
                'owner_type', 'platform',
                'owner_id', 'tobdee',
                'direction', 'CREDIT',
                'amount_satang', v_row.platform_fee_satang_snapshot
              )
            );
          end if;

          perform public.post_double_entry_tx(
            'decision-final:' || v_row.id::text,
            'REWARD_SETTLED',
            'survey_responses',
            v_row.id::text,
            v_mode,
            null,
            jsonb_build_object('source', 'lifecycle_auto_approve'),
            v_entries
          );
        end if;

        if v_row.respondent_user_id is not null then
          insert into public.notifications (user_id, category, title, body, href, metadata_json)
          values (
            v_row.respondent_user_id,
            'reward',
            'คำตอบผ่านการตรวจสอบแล้ว',
            case
              when v_row.reward_satang_snapshot > 0 then
                'แบบสอบถาม "' || left(v_row.project_title, 70) || '" ผ่านเกณฑ์แล้ว ยอดรางวัล ' ||
                to_char(v_row.reward_satang_snapshot::numeric / 100.0, 'FM999990.00') || ' บาท เข้ากระเป๋าเงินของคุณแล้ว'
              else
                'แบบสอบถาม "' || left(v_row.project_title, 70) || '" ผ่านการตรวจสอบคุณภาพเรียบร้อยแล้ว'
            end,
            '/wallet',
            jsonb_build_object('responseId', v_row.id, 'rewardSatang', v_row.reward_satang_snapshot)
          );
        end if;

        v_auto_approved := v_auto_approved + 1;
      end if;
    exception when others then
      v_skipped_errors := v_skipped_errors + 1;
    end;
  end loop;

  for v_row in
    select
      sr.id,
      s.project_id,
      sv.total_cost_per_response_satang
    from public.survey_responses sr
    join public.surveys s on s.id = sr.survey_id
    join public.survey_versions sv on sv.id = sr.survey_version_id
    where sr.status = 'REJECTED_APPEALABLE'
      and sr.appeal_deadline_at is not null
      and sr.appeal_deadline_at < now()
      and not exists (
        select 1
        from public.appeals a
        where a.response_id = sr.id
      )
    order by sr.appeal_deadline_at asc
    limit 200
    for update of sr skip locked
  loop
    begin
      update public.survey_responses
      set status = 'REJECTED_FINAL',
          updated_at = now()
      where id = v_row.id
        and status = 'REJECTED_APPEALABLE';

      if found then
        if v_row.project_id is not null and v_row.total_cost_per_response_satang > 0 then
          v_entries := jsonb_build_array(
            jsonb_build_object(
              'account_type', 'project_reserved',
              'owner_type', 'project',
              'owner_id', v_row.project_id::text,
              'direction', 'DEBIT',
              'amount_satang', v_row.total_cost_per_response_satang
            ),
            jsonb_build_object(
              'account_type', 'project_available',
              'owner_type', 'project',
              'owner_id', v_row.project_id::text,
              'direction', 'CREDIT',
              'amount_satang', v_row.total_cost_per_response_satang
            )
          );

          perform public.post_double_entry_tx(
            'decision-final:' || v_row.id::text,
            'RESERVE_RELEASED',
            'survey_responses',
            v_row.id::text,
            v_mode,
            null,
            jsonb_build_object('source', 'lifecycle_appeal_expired'),
            v_entries
          );
        end if;

        v_auto_finalized := v_auto_finalized + 1;
      end if;
    exception when others then
      v_skipped_errors := v_skipped_errors + 1;
    end;
  end loop;

  return jsonb_build_object(
    'expiredReservationsReleased', v_expired_released,
    'autoApprovedCount', v_auto_approved,
    'autoFinalizedCount', v_auto_finalized,
    'skippedErrors', v_skipped_errors,
    'ranAt', now()
  );
end;
$$;

revoke all on function public.run_marketplace_lifecycle_jobs(integer, text)
  from public, anon, authenticated;
grant execute on function public.run_marketplace_lifecycle_jobs(integer, text)
  to service_role;
