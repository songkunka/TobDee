-- Local sandbox only. Both commands serialize with save_survey_draft.
begin;
-- The existing owner policies allow direct status changes. Keep draft creation
-- and metadata edits, but route publication and version updates through the server.
create policy sandbox_project_insert on public.research_projects as restrictive for insert to authenticated
  with check(status='DRAFT' and published_at is null);
create policy sandbox_project_update on public.research_projects as restrictive for update to authenticated
  using(status in ('DRAFT','NEEDS_REVISION') and published_at is null)
  with check(status in ('DRAFT','NEEDS_REVISION') and published_at is null);
create policy sandbox_version_insert on public.survey_versions as restrictive for insert to authenticated
  with check(status='DRAFT' and not is_locked);
create policy sandbox_document_insert on public.ethics_documents as restrictive for insert to authenticated
  with check(status='UPLOADED');
revoke update,delete on public.survey_versions from authenticated,anon;
revoke insert,update,delete on public.quotas, public.target_criteria from authenticated,anon;
create or replace function public.lock_sandbox_draft(p_project uuid,p_actor uuid,p_version uuid,p_updated timestamptz)
returns public.survey_versions language plpgsql set search_path=public as $$
declare sid uuid; v public.survey_versions%rowtype;
begin
  select s.id into strict sid from public.research_projects p join public.surveys s on s.project_id=p.id
    where p.id=p_project and p.owner_id=p_actor and p.published_at is null and p.status in
    ('DRAFT','AI_SCREENING','NEEDS_ETHICS_REVIEW','WAITING_FOR_DOCUMENTS','DOCUMENT_REVIEW',
     'ADMIN_REVIEW','NEEDS_REVISION','FUNDING_REQUIRED','READY_TO_PUBLISH') for update of s,p;
  select * into strict v from public.survey_versions where survey_id=sid order by version_number desc limit 1 for update;
  if v.id is distinct from p_version or v.updated_at is distinct from p_updated or v.status<>'DRAFT' or v.is_locked
    or exists(select 1 from public.survey_responses where survey_version_id=v.id)
    or exists(select 1 from public.participant_consents where survey_version_id=v.id)
    or exists(select 1 from public.quotas where survey_version_id=v.id and
      (reserved_count+completed_count>0 or criteria_json<>'{}'))
    or (select count(*) from public.quotas where survey_version_id=v.id)>1
    or exists(select 1 from public.target_criteria where survey_version_id=v.id
      and criteria_json - 'gender' - 'province'<>'{}')
  then raise exception 'invalid draft'; end if;
  return v;
end $$;

create or replace function public.configure_sandbox_survey(p_project uuid,p_actor uuid,p_version uuid,p_updated timestamptz,
  p_reward bigint,p_criteria jsonb,p_target integer,p_label text)
returns jsonb language plpgsql set search_path=public as $$
declare v public.survey_versions%rowtype; fee bigint;
begin
  v:=public.lock_sandbox_draft(p_project,p_actor,p_version,p_updated);
  if p_reward not between 0 and 500000 or p_target not between 1 and 100000
    or char_length(trim(p_label)) not between 1 and 120 or p_criteria - 'gender' - 'province'<>'{}'
    or exists(select 1 from public.ai_reviews where survey_version_id=v.id and status='COMPLETED' and review_type='ethics')
    or exists(select 1 from public.ethics_documents where approved_version_id=v.id)
    or exists(select 1 from public.ethics_reviews where survey_version_id=v.id)
    or exists(select 1 from public.admin_project_reviews where survey_version_id=v.id)
  then raise exception 'settings frozen or invalid'; end if;
  fee:=(p_reward*v.platform_fee_bps_snapshot+5000)/10000;
  insert into public.target_criteria(survey_version_id,criteria_json) values(v.id,p_criteria)
    on conflict(survey_version_id) do update set criteria_json=excluded.criteria_json,updated_at=now();
  update public.quotas set label=p_label,target_count=p_target,updated_at=now() where survey_version_id=v.id;
  if not found then
    insert into public.quotas(survey_version_id,label,target_count) values(v.id,p_label,p_target);
  end if;
  update public.survey_versions set reward_satang_snapshot=p_reward,platform_fee_satang_snapshot=fee,
    total_cost_per_response_satang=p_reward+fee,updated_at=clock_timestamp() where id=v.id;
  return jsonb_build_object('versionId',v.id);
end $$;

create or replace function public.publish_sandbox_survey(p_project uuid,p_actor uuid,p_version uuid,p_updated timestamptz,
  p_required bigint,p_status text,p_previous text)
returns text language plpgsql set search_path=public as $$
declare
  v public.survey_versions%rowtype;
  p public.research_projects%rowtype;
  policy public.ethics_policies%rowtype;
  amount bigint;
  account jsonb;
begin
  v:=public.lock_sandbox_draft(p_project,p_actor,p_version,p_updated);
  select * into strict p from public.research_projects where id=p_project and status=p_previous;
  select * into strict policy from public.ethics_policies where category=p.category for share;
  select target_count*v.total_cost_per_response_satang into strict amount from public.quotas
    where survey_version_id=v.id for update;
  if amount is distinct from p_required or policy.is_blocked_in_mvp or trim(v.consent_content_snapshot)=''
    or trim(v.consent_version)='' or not exists(select 1 from public.survey_sections ss
      join public.questions q on q.section_id=ss.id where ss.survey_version_id=v.id)
    or not exists(select 1 from public.ai_reviews where project_id=p.id and survey_version_id=v.id
      and review_type='ethics' and status='COMPLETED' and is_mock)
  then raise exception 'incomplete'; end if;

  if p.status in ('ADMIN_REVIEW','DOCUMENT_REVIEW') then raise exception 'review pending'; end if;
  if p_status in ('ADMIN_REVIEW','PUBLISHED') then
    if (policy.requires_ec_irb or p.requires_ethics_approval) and not coalesce((
        select decision='APPROVED' and reviewer_id<>p_actor and (expiry_date is null or expiry_date>current_date)
        from public.ethics_reviews where project_id=p.id and survey_version_id=v.id order by created_at desc limit 1
      ),false) then raise exception 'ethics'; end if;
    if exists(select 1 from unnest(policy.required_doc_types) as doc(kind) where not coalesce((
      select status='VERIFIED' and (expiry_date is null or expiry_date>current_date)
      from public.ethics_documents where project_id=p.id and approved_version_id=v.id and doc_type=doc.kind
      order by created_at desc limit 1),false)) then raise exception 'documents'; end if;
  end if;
  if p_status='PUBLISHED' then
    if (p.is_first_project or coalesce((select value_json::boolean from public.system_configs
        where key='require_admin_review_all_projects'),true)) and not coalesce((
        select decision='APPROVED_FOR_PLATFORM' and admin_id<>p_actor from public.admin_project_reviews
        where project_id=p.id and survey_version_id=v.id order by created_at desc limit 1
      ),false) then raise exception 'admin'; end if;
    if amount>0 then
      account:=jsonb_build_object('owner_type','project','owner_id',p.id,'amount_satang',amount);
      perform public.post_double_entry_tx('reserve:'||p.id||':'||v.id,'PROJECT_RESERVE','survey_versions',
        v.id::text,'sandbox',p_actor,'{}',jsonb_build_array(
        account||jsonb_build_object('account_type','project_available','direction','DEBIT'),
        account||jsonb_build_object('account_type','project_reserved','direction','CREDIT')));
    end if;
    update public.survey_versions set status='PUBLISHED',is_locked=true,updated_at=clock_timestamp() where id=v.id;
  elsif p_status not in ('DOCUMENT_REVIEW','ADMIN_REVIEW') then raise exception 'invalid transition';
  end if;
  update public.research_projects set status=p_status,updated_at=now(),
    published_at=case when p_status='PUBLISHED' then now() end where id=p.id;
  return p_status;
end $$;
revoke all on function public.lock_sandbox_draft(uuid,uuid,uuid,timestamptz) from public,anon,authenticated;
grant execute on function public.lock_sandbox_draft(uuid,uuid,uuid,timestamptz) to service_role;
revoke all on function public.configure_sandbox_survey(uuid,uuid,uuid,timestamptz,bigint,jsonb,integer,text) from public,anon,authenticated;
grant execute on function public.configure_sandbox_survey(uuid,uuid,uuid,timestamptz,bigint,jsonb,integer,text) to service_role;
revoke all on function public.publish_sandbox_survey(uuid,uuid,uuid,timestamptz,bigint,text,text) from public,anon,authenticated;
grant execute on function public.publish_sandbox_survey(uuid,uuid,uuid,timestamptz,bigint,text,text) to service_role;
commit;
