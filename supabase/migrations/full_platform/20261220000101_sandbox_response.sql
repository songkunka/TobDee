-- Sandbox only. No production identity or payment authority.
-- Apply after full_platform in an isolated test database, never automatically.
begin;

create table identity_vault.sandbox_attempts (
  response_id uuid primary key references public.survey_responses(id) on delete cascade,
  survey_id uuid not null references public.surveys(id),
  person_key bytea not null,
  consent_id uuid not null unique references public.participant_consents(id),
  revision integer not null default 1,
  draft jsonb not null default '{}',
  unique (survey_id, person_key)
);
alter table identity_vault.sandbox_attempts enable row level security;
revoke all on identity_vault.sandbox_attempts from public, anon, authenticated;
-- A respondent must not bypass consent/validation or expose partial answers.
drop policy if exists respondent_inserts_own_answers on public.response_answers;
revoke insert,update,delete on public.response_answers from anon,authenticated;
revoke execute on function public.reserve_quota_slot(uuid,uuid,uuid,uuid,integer) from service_role;

create function identity_vault.clean_sandbox_attempt() returns trigger
language plpgsql security definer set search_path = pg_catalog as $$
begin
  if new.pseudonym_id is null then
    delete from identity_vault.sandbox_attempts where response_id = new.id;
  elsif new.status <> 'STARTED' then
    update identity_vault.sandbox_attempts set draft = '{}' where response_id = new.id;
  end if;
  return new;
end $$;
create trigger clean_trial after update of status,pseudonym_id on public.survey_responses
for each row execute function identity_vault.clean_sandbox_attempt();

create function public.sandbox_response(
  p_user uuid, p_survey uuid, p_action text, p_version uuid default null,
  p_consent text default null, p_revision integer default null, p_answers jsonb default '{}'
) returns jsonb language plpgsql security definer set search_path = pg_catalog as $$
declare
  s public.surveys%rowtype;
  v public.survey_versions%rowtype;
  r public.survey_responses%rowtype;
  a identity_vault.sandbox_attempts%rowtype;
  prof public.respondent_profiles%rowtype;
  cfg record;
  sig text;
  person bytea;
  rid uuid;
  cid uuid;
  quota uuid;
  qs jsonb;
  q jsonb;
  val jsonb;
  n timestamptz;
begin
  if p_action is null or p_action not in ('read','start','save','submit','withdraw') then
    raise exception 'invalid_operation';
  end if;
  select * into s from public.surveys where id=p_survey for share;
  select owner_id,status into cfg from public.research_projects where id=s.project_id for share;
  if s.id is null or cfg.owner_id = p_user or cfg.status is distinct from 'PUBLISHED' then
    return jsonb_build_object('state','blocked');
  end if;
  select duplicate_signal_hash into sig from identity_vault.user_identities
    where user_id=p_user and is_mock and legal_verification_status='mock_verified'
      and erased_at is null for share;
  if nullif(btrim(sig),'') is null then return jsonb_build_object('state','identity'); end if;
  if exists (select 1 from identity_vault.user_identities where user_id=cfg.owner_id
      and duplicate_signal_hash=sig and erased_at is null) then
    return jsonb_build_object('state','blocked');
  end if;
  select * into prof from public.respondent_profiles where user_id=p_user for share;
  if prof.pseudonym_id is null or prof.birth_year is null or not prof.age_confirmed_18_plus
    or extract(year from now() at time zone 'UTC')-prof.birth_year < 18 then
    return jsonb_build_object('state','age');
  end if;
  -- Serialize retries across accounts with the same trusted sandbox signal.
  person := sha256(convert_to(s.id::text || ':' || sig,'UTF8'));
  perform pg_advisory_xact_lock(hashtextextended(encode(person,'hex'),0));
  select * into a from identity_vault.sandbox_attempts
    where survey_id=s.id and person_key=person;
  if a.response_id is not null then
    select * into r from public.survey_responses where id=a.response_id for update;
    if r.pseudonym_id is distinct from prof.pseudonym_id or r.survey_id is distinct from s.id then
      return jsonb_build_object('state','blocked');
    end if;
    select * into a from identity_vault.sandbox_attempts where response_id=r.id for update;
  elsif exists (
    select 1 from public.survey_responses sr
      left join public.respondent_profiles rp on rp.pseudonym_id=sr.pseudonym_id
      left join identity_vault.user_identities ui on ui.user_id=rp.user_id
      where sr.survey_id=s.id and (sr.pseudonym_id=prof.pseudonym_id or ui.duplicate_signal_hash=sig)
  ) then
    -- Never invent consent for a pre-migration attempt.
    return jsonb_build_object('state','blocked');
  end if;

  n := clock_timestamp();
  if r.id is not null then
    if r.status='STARTED' and (r.reservation_expires_at<=n or s.end_at<=n) then
      update public.survey_responses set status='EXPIRED',reservation_released_at=n,updated_at=n where id=r.id;
      update public.quotas set reserved_count=reserved_count-1 where id=r.quota_id;
      return jsonb_build_object('state','expired');
    end if;
    if r.status<>'STARTED' then
      return jsonb_build_object('state',case when r.status='WITHDRAWN' then 'withdrawn'
        when r.status='EXPIRED' then 'expired' when r.submitted_at is not null then 'submitted' else 'blocked' end);
    end if;
    if not exists (select 1 from public.participant_consents where id=a.consent_id
      and withdrawn_at is null and pseudonym_id=prof.pseudonym_id and survey_version_id=r.survey_version_id) then
      return jsonb_build_object('state','blocked');
    end if;
    -- An immediately repeated save may be acknowledged, but never overwrite another tab.
    if p_action='save' and p_revision=a.revision-1 and p_version=r.survey_version_id and p_answers=a.draft then
      p_action := 'read';
    end if;
    if p_action not in ('read','start') and
       (p_revision is distinct from a.revision or p_version is distinct from r.survey_version_id) then
      return jsonb_build_object('state','stale');
    end if;
    if p_action='withdraw' then
      update public.participant_consents set withdrawn_at=n where id=a.consent_id;
      update public.survey_responses set status='WITHDRAWN',reservation_released_at=n,updated_at=n where id=r.id;
      update public.quotas set reserved_count=reserved_count-1 where id=r.quota_id;
      return jsonb_build_object('state','withdrawn');
    end if;
  elsif p_action not in ('start','read') then
    return jsonb_build_object('state','blocked');
  end if;
  if s.start_at>n or s.end_at<=n then return jsonb_build_object('state','closed'); end if;
  select * into v from public.survey_versions where survey_id=s.id and is_locked
    and ((r.id is null and status='PUBLISHED') or (r.id is not null and id=r.survey_version_id
      and status in ('PUBLISHED','ARCHIVED')))
    order by version_number desc limit 1 for share;
  if v.id is null or btrim(v.consent_content_snapshot)='' or btrim(v.consent_version)='' then
    return jsonb_build_object('state','blocked');
  end if;
  if r.id is null and exists(select 1 from public.target_criteria where survey_version_id=v.id and
      ((criteria_json ? 'gender' and prof.gender is distinct from (criteria_json->>'gender'))
       or (criteria_json ? 'province' and prof.province is distinct from (criteria_json->>'province')))) then
    return jsonb_build_object('state','ineligible');
  end if;
  if exists(select 1 from public.target_criteria where survey_version_id=v.id
      and criteria_json - 'gender' - 'province'<>'{}')
    or exists(select 1 from public.quotas where survey_version_id=v.id and criteria_json<>'{}')
    or exists(select 1 from public.survey_sections ss join public.questions x on x.section_id=ss.id
      where ss.survey_version_id=v.id and (x.is_screening or x.config_json<>'{}' or x.randomize_options)) then
    return jsonb_build_object('state','unsupported');
  end if;
  select jsonb_agg(jsonb_build_object('id',x.id,'text',x.text,'description',x.description,
    'question_type',x.question_type,'is_required',x.is_required,'question_options',
    coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'label',o.label) order by o.sort_order,o.id)
      from public.question_options o where o.question_id=x.id),'[]'::jsonb))
    order by ss.sort_order,ss.id,x.sort_order,x.id) into qs
    from public.survey_sections ss join public.questions x on x.section_id=ss.id
    where ss.survey_version_id=v.id;
  if qs is null or exists(select 1 from jsonb_array_elements(qs) x
    where x->>'question_type' in ('single_choice','multiple_choice') and jsonb_array_length(x->'question_options')=0)
    then return jsonb_build_object('state','unsupported'); end if;

  if r.id is null then
    if p_action='start' then perform public.release_expired_quota_reservations(); end if;
    if p_action='read' and exists (
      select 1 from public.quotas where survey_version_id=v.id and criteria_json='{}'
        and (reserved_count+completed_count<target_count or exists (
          select 1 from public.survey_responses old_r where old_r.quota_id=quotas.id
            and old_r.status='STARTED' and old_r.reservation_expires_at<n))
    ) then return jsonb_build_object('state','ready','version',v.id); end if;
    if p_action='read' then return jsonb_build_object('state','full'); end if;
    select id into quota from public.quotas where survey_version_id=v.id and criteria_json='{}'
      and reserved_count+completed_count<target_count order by id limit 1 for update;
    if quota is null then return jsonb_build_object('state','full'); end if;
    if p_consent is distinct from v.consent_version or p_version is distinct from v.id then
      return jsonb_build_object('state','stale');
    end if;
    n := clock_timestamp();
    if s.end_at<=n then return jsonb_build_object('state','closed'); end if;
    insert into public.survey_responses(survey_id,survey_version_id,quota_id,pseudonym_id,
      attempt_number,started_at,reservation_expires_at)
    values(s.id,v.id,quota,prof.pseudonym_id,1,n,
      least(s.end_at,n + make_interval(mins => coalesce((select value_json::integer
        from public.system_configs where key='quota_reservation_minutes'),30))))
      returning id into rid;
    update public.quotas set reserved_count=reserved_count+1,updated_at=n where id=quota;
    insert into public.participant_consents(survey_version_id,pseudonym_id,consent_version)
      values(v.id,prof.pseudonym_id,v.consent_version) returning id into cid;
    insert into identity_vault.sandbox_attempts(response_id,survey_id,person_key,consent_id)
      values(rid,s.id,person,cid) returning * into a;
    select * into r from public.survey_responses where id=rid;
  end if;

  if p_action in ('save','submit') then
    if jsonb_typeof(p_answers) is distinct from 'object' or octet_length(p_answers::text)>256000
      or exists(select 1 from jsonb_object_keys(p_answers) k where not exists
        (select 1 from jsonb_array_elements(qs) x where x->>'id'=k)) then
      raise exception 'invalid_answer';
    end if;
    for q in select * from jsonb_array_elements(qs) loop
      val := p_answers->(q->>'id');
      if val is null or val='[]' or (jsonb_typeof(val)='string' and btrim(val#>>'{}')='') then
        if p_action='submit' and (q->>'is_required')::boolean then raise exception 'invalid_answer'; end if;
        p_answers := p_answers - (q->>'id');
        continue;
      end if;
      if q->>'question_type'='multiple_choice' then
        if jsonb_typeof(val)<>'array' then raise exception 'invalid_answer'; end if;
        if jsonb_array_length(val)<>(select count(distinct o->>'id') from jsonb_array_elements(q->'question_options') o
          where val ? (o->>'id')) then raise exception 'invalid_answer'; end if;
      elsif jsonb_typeof(val)<>'string' or length(val#>>'{}')>5000 then raise exception 'invalid_answer';
      elsif q->>'question_type'='single_choice' and not exists
        (select 1 from jsonb_array_elements(q->'question_options') o where o->'id'=val) then raise exception 'invalid_answer';
      elsif q->>'question_type'='yes_no' and val#>>'{}' not in ('yes','no') then raise exception 'invalid_answer';
      elsif q->>'question_type' in ('rating','number') and val#>>'{}' !~ '^-?[0-9]+([.][0-9]+)?$' then raise exception 'invalid_answer';
      elsif q->>'question_type'='date' and (val#>>'{}' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        or (val#>>'{}')::date::text<>val#>>'{}') then raise exception 'invalid_answer';
      end if;
    end loop;
    if p_action='submit' then
      insert into public.response_answers(response_id,question_id,answer_json)
        select r.id,key::uuid,value from jsonb_each(p_answers);
      update public.quotas set reserved_count=reserved_count-1,completed_count=completed_count+1,updated_at=n
        where id=r.quota_id;
      update public.survey_responses set status='SUBMITTED',submitted_at=n,reservation_released_at=n,
        duration_seconds=greatest(0,extract(epoch from n-started_at)::integer),updated_at=n where id=r.id;
      return jsonb_build_object('state','submitted');
    end if;
    update identity_vault.sandbox_attempts set draft=p_answers,revision=revision+1
      where response_id=r.id returning * into a;
  end if;
  return jsonb_build_object('state','draft','revision',a.revision,'answers',a.draft,
    'expires',r.reservation_expires_at,'snapshot',jsonb_build_object('version',v.id,
    'consent',v.consent_content_snapshot,'consentVersion',v.consent_version,'questions',qs));
end $$;
revoke all on function public.sandbox_response(uuid,uuid,text,uuid,text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.sandbox_response(uuid,uuid,text,uuid,text,integer,jsonb) to service_role;
commit;
