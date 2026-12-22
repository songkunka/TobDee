-- ============================================================================
-- TobDee Core Loop Automation Migration
-- Automated marketplace lifecycle sweep:
--   1. Release expired STARTED quota reservations
--   2. Auto-approve unflagged responses past quality review window & settle rewards
--   3. Auto-finalize REJECTED_APPEALABLE responses past appeal deadline & release reserve
--
-- Non-destructive (zero DROP statements), idempotent, and uses the unified
-- terminal ledger idempotency key `decision-final:<response_id>` so automatic
-- sweeps and manual admin decisions are strictly mutually exclusive.
-- ============================================================================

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
  -- Job 1: Release expired STARTED quota reservations.
  v_expired_released := public.release_expired_quota_reservations();

  -- Job 2: Auto-approve unflagged responses past quality review window.
  for v_row in
    select
      sr.id,
      sr.survey_id,
      sr.survey_version_id,
      sr.pseudonym_id,
      s.project_id,
      sv.reward_satang_snapshot,
      sv.platform_fee_satang_snapshot,
      sv.total_cost_per_response_satang,
      rp.user_id as respondent_user_id
    from public.survey_responses sr
    join public.surveys s on s.id = sr.survey_id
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

        v_auto_approved := v_auto_approved + 1;
      end if;
    exception when others then
      -- Isolate single-row ledger anomalies so remaining batch rows settle cleanly.
      v_skipped_errors := v_skipped_errors + 1;
    end;
  end loop;

  -- Job 3: Auto-finalize REJECTED_APPEALABLE responses whose appeal window expired.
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
