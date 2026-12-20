-- One transaction per editor save. Only the authenticated API supplies p_owner.
begin;
create function public.save_survey_draft(
  p_owner uuid, p_project uuid, p_base uuid, p_updated timestamptz, p_draft jsonb
) returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  sid uuid;
  prior public.survey_versions%rowtype;
  target public.survey_versions%rowtype;
  fork boolean;
  reward bigint;
  bps integer;
  fee bigint;
  section jsonb;
  question jsonb;
  section_id_new uuid;
  question_id_new uuid;
begin
  select s.id into sid
    from public.research_projects p join public.surveys s on s.project_id = p.id
    where p.id = p_project and p.owner_id = p_owner for update of s, p;
  if not found then raise exception 'project_not_found'; end if;

  select * into prior from public.survey_versions
    where survey_id = sid order by version_number desc limit 1 for update;
  if prior.id is distinct from p_base or prior.updated_at is distinct from p_updated then
    raise exception 'draft_conflict';
  end if;

  -- Never reuse a version carrying reviews, consents or responses.
  fork := prior.id is null or prior.is_locked or prior.status <> 'DRAFT'
    or exists(select 1 from public.survey_responses where survey_version_id = prior.id)
    or exists(select 1 from public.participant_consents where survey_version_id = prior.id)
    or exists(select 1 from public.ai_reviews where survey_version_id = prior.id)
    or exists(select 1 from public.ethics_assessments where survey_version_id = prior.id)
    or exists(select 1 from public.ethics_documents where approved_version_id = prior.id)
    or exists(select 1 from public.ethics_reviews where survey_version_id = prior.id)
    or exists(select 1 from public.admin_project_reviews where survey_version_id = prior.id);

  reward := coalesce((p_draft->>'reward_satang')::bigint, prior.reward_satang_snapshot,
    (select value_json::bigint from public.system_configs where key='default_reward_satang'), 2000);
  bps := coalesce((select value_json::integer from public.system_configs where key='platform_fee_bps'),
    prior.platform_fee_bps_snapshot, 3500);
  fee := (reward * bps + 5000) / 10000;

  if fork then
    -- A fresh draft needs fresh checks; do not carry a pending decision onto a new version.
    update public.research_projects set status='DRAFT',updated_at=now()
      where id=p_project and published_at is null and status in
        ('AI_SCREENING','NEEDS_ETHICS_REVIEW','WAITING_FOR_DOCUMENTS','DOCUMENT_REVIEW','ADMIN_REVIEW',
         'NEEDS_REVISION','FUNDING_REQUIRED','READY_TO_PUBLISH');
    insert into public.survey_versions (
      survey_id, version_number, status, is_locked, consent_version, consent_content_snapshot,
      estimated_minutes, reward_satang_snapshot, platform_fee_bps_snapshot,
      platform_fee_satang_snapshot, total_cost_per_response_satang
    ) values (
      sid, coalesce(prior.version_number, 0)+1, 'DRAFT', false,
      p_draft->>'consent_version', p_draft->>'consent_content_snapshot',
      (p_draft->>'estimated_minutes')::integer, reward, bps, fee, reward+fee
    ) returning * into target;
  else
    update public.survey_versions set
      consent_version = p_draft->>'consent_version',
      consent_content_snapshot = p_draft->>'consent_content_snapshot',
      estimated_minutes = (p_draft->>'estimated_minutes')::integer,
      reward_satang_snapshot = reward, platform_fee_bps_snapshot = bps,
      platform_fee_satang_snapshot = fee, total_cost_per_response_satang = reward+fee,
      updated_at = clock_timestamp()
    where id = prior.id and not is_locked and status = 'DRAFT' returning * into target;
    if not found then raise exception 'draft_conflict'; end if;
    delete from public.survey_sections where survey_version_id = target.id;
  end if;

  for section in select value from jsonb_array_elements(p_draft->'sections') loop
    insert into public.survey_sections(survey_version_id,title,description,sort_order)
      values(target.id,section->>'title',section->>'description',(section->>'sort_order')::int)
      returning id into section_id_new;
    for question in select value from jsonb_array_elements(section->'questions') loop
      insert into public.questions(section_id,question_type,text,description,is_required,
        is_screening,randomize_options,config_json,sort_order)
      values(section_id_new,question->>'question_type',question->>'text',question->>'description',
        (question->>'is_required')::boolean,(question->>'is_screening')::boolean,
        (question->>'randomize_options')::boolean,question->'config_json',(question->>'sort_order')::int)
      returning id into question_id_new;
      insert into public.question_options(question_id,label,value,sort_order)
        select question_id_new,o->>'label',o->>'value',(o->>'sort_order')::int
        from jsonb_array_elements(question->'options') o;
    end loop;
  end loop;

  return jsonb_build_object(
    'surveyVersionId',target.id,'versionNumber',target.version_number,'createdNewVersion',fork,
    'updatedAt',target.updated_at,'pricing',jsonb_build_object('currency','THB',
      'respondentRewardSatang',reward,'platformFeeBps',bps,'platformFeeSatang',fee,
      'totalPerResponseSatang',reward+fee));
end;
$$;
revoke all on function public.save_survey_draft(uuid,uuid,uuid,timestamptz,jsonb) from public,anon,authenticated;
grant execute on function public.save_survey_draft(uuid,uuid,uuid,timestamptz,jsonb) to service_role;
commit;
