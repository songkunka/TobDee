-- ============================================================================
-- TobDee Group 1 Migration B (Staging Sandbox Runner):
-- Enables `randomize_options`, attention/screening check (`is_screening` +
-- `config_json.expected_option_values`), and automated server-side quality
-- scoring (`failed_screening`, `speeding_extreme`, `straight_lining`) inside
-- `public.sandbox_response`.
--
-- Security invariant: NEVER exposes `expected_option_values` in the respondent
-- snapshot JSON. Non-destructive (zero DROP statements).
-- ============================================================================

create or replace function public.sandbox_response(
  p_user uuid,
  p_survey uuid,
  p_action text,
  p_version uuid default null,
  p_consent text default null,
  p_revision integer default null,
  p_answers jsonb default '{}'
)
returns jsonb
language plpgsql
security definer
set search_path = pg_catalog
as $$
declare
  s public.surveys%rowtype;
  v public.survey_versions%rowtype;
  r public.survey_responses%rowtype;
  a identity_vault.sandbox_attempts%rowtype;
  prof public.respondent_profiles%rowtype;
  cfg record;
  tc jsonb;
  sig text;
  person bytea;
  rid uuid;
  cid uuid;
  quota uuid;
  qs jsonb;
  qs_internal jsonb;
  q jsonb;
  val jsonb;
  n timestamptz;
  v_age integer;
  v_duration integer;
  v_q_count integer := 0;
  v_min_expected_sec integer := 8;
  v_failed_screening integer := 0;
  v_expected_vals jsonb;
  v_chosen_val text;
  v_chosen_vals text[];
  v_expected_arr text[];
  v_comp_count integer := 0;
  v_comp_first text := null;
  v_comp_all_same boolean := true;
  v_comp_key text;
  v_opt_idx integer;
  v_quality_score numeric(5, 2) := 100.00;
  v_auto_flagged boolean := false;
  v_allowed_keys text[] := array[
    'gender', 'genders',
    'province', 'provinces',
    'regions',
    'age_min', 'age_max',
    'income_ranges',
    'education_levels',
    'occupations',
    'interests'
  ];
begin
  if p_action is null or p_action not in ('read', 'start', 'save', 'submit', 'withdraw') then
    raise exception 'invalid_operation';
  end if;

  select * into s from public.surveys where id = p_survey for share;
  select owner_id, status into cfg from public.research_projects where id = s.project_id for share;
  if s.id is null or cfg.owner_id = p_user or cfg.status is distinct from 'PUBLISHED' then
    return jsonb_build_object('state', 'blocked');
  end if;

  select duplicate_signal_hash into sig
  from identity_vault.user_identities
  where user_id = p_user
    and is_mock
    and legal_verification_status = 'mock_verified'
    and erased_at is null
  for share;

  if nullif(btrim(sig), '') is null then
    return jsonb_build_object('state', 'identity');
  end if;

  if exists (
    select 1 from identity_vault.user_identities
    where user_id = cfg.owner_id
      and duplicate_signal_hash = sig
      and erased_at is null
  ) then
    return jsonb_build_object('state', 'blocked');
  end if;

  select * into prof from public.respondent_profiles where user_id = p_user for share;
  v_age := case
    when prof.birth_year is not null then
      extract(year from now() at time zone 'Asia/Bangkok')::integer - prof.birth_year
    else null
  end;

  if prof.pseudonym_id is null
    or prof.birth_year is null
    or not prof.age_confirmed_18_plus
    or v_age < 18
  then
    return jsonb_build_object('state', 'age');
  end if;

  person := sha256(convert_to(s.id::text || ':' || sig, 'UTF8'));
  perform pg_advisory_xact_lock(hashtextextended(encode(person, 'hex'), 0));

  select * into a
  from identity_vault.sandbox_attempts
  where survey_id = s.id and person_key = person;

  if a.response_id is not null then
    select * into r from public.survey_responses where id = a.response_id for update;
    if r.pseudonym_id is distinct from prof.pseudonym_id or r.survey_id is distinct from s.id then
      return jsonb_build_object('state', 'blocked');
    end if;
    select * into a from identity_vault.sandbox_attempts where response_id = r.id for update;
  elsif exists (
    select 1 from public.survey_responses sr
    left join public.respondent_profiles rp on rp.pseudonym_id = sr.pseudonym_id
    left join identity_vault.user_identities ui on ui.user_id = rp.user_id
    where sr.survey_id = s.id
      and (sr.pseudonym_id = prof.pseudonym_id or ui.duplicate_signal_hash = sig)
  ) then
    return jsonb_build_object('state', 'blocked');
  end if;

  n := clock_timestamp();
  if r.id is not null then
    if r.status = 'STARTED' and (r.reservation_expires_at <= n or s.end_at <= n) then
      update public.survey_responses set status = 'EXPIRED', reservation_released_at = n, updated_at = n where id = r.id;
      update public.quotas set reserved_count = greatest(0, reserved_count - 1) where id = r.quota_id;
      return jsonb_build_object('state', 'expired');
    end if;
    if r.status <> 'STARTED' then
      return jsonb_build_object('state', case
        when r.status = 'WITHDRAWN' then 'withdrawn'
        when r.status = 'EXPIRED' then 'expired'
        when r.submitted_at is not null then 'submitted'
        else 'blocked'
      end);
    end if;
    if not exists (
      select 1 from public.participant_consents
      where id = a.consent_id
        and withdrawn_at is null
        and pseudonym_id = prof.pseudonym_id
        and survey_version_id = r.survey_version_id
    ) then
      return jsonb_build_object('state', 'blocked');
    end if;
    if p_action = 'save' and p_revision = a.revision - 1 and p_version = r.survey_version_id and p_answers = a.draft then
      p_action := 'read';
    end if;
    if p_action not in ('read', 'start') and
       (p_revision is distinct from a.revision or p_version is distinct from r.survey_version_id) then
      return jsonb_build_object('state', 'stale');
    end if;
    if p_action = 'withdraw' then
      update public.participant_consents set withdrawn_at = n where id = a.consent_id;
      update public.survey_responses set status = 'WITHDRAWN', reservation_released_at = n, updated_at = n where id = r.id;
      update public.quotas set reserved_count = greatest(0, reserved_count - 1) where id = r.quota_id;
      return jsonb_build_object('state', 'withdrawn');
    end if;
  elsif p_action not in ('start', 'read') then
    return jsonb_build_object('state', 'blocked');
  end if;

  if s.start_at > n or s.end_at <= n then
    return jsonb_build_object('state', 'closed');
  end if;

  select * into v
  from public.survey_versions
  where survey_id = s.id
    and is_locked
    and ((r.id is null and status = 'PUBLISHED') or (r.id is not null and id = r.survey_version_id and status in ('PUBLISHED', 'ARCHIVED')))
  order by version_number desc
  limit 1
  for share;

  if v.id is null or btrim(v.consent_content_snapshot) = '' or btrim(v.consent_version) = '' then
    return jsonb_build_object('state', 'blocked');
  end if;

  select criteria_json into tc from public.target_criteria where survey_version_id = v.id;

  if tc is not null and (tc - v_allowed_keys) <> '{}'::jsonb then
    return jsonb_build_object('state', 'unsupported');
  end if;

  if r.id is null and tc is not null and tc <> '{}'::jsonb then
    if (tc ? 'gender' and prof.gender is distinct from (tc->>'gender'))
      or (tc ? 'genders' and jsonb_array_length(tc->'genders') > 0 and (
        prof.gender is null or not exists (
          select 1 from jsonb_array_elements_text(tc->'genders') g where g = prof.gender
        )
      ))
      or (tc ? 'province' and prof.province is distinct from (tc->>'province'))
      or (tc ? 'provinces' and jsonb_array_length(tc->'provinces') > 0 and (
        prof.province is null or not exists (
          select 1 from jsonb_array_elements_text(tc->'provinces') p where p = prof.province
        )
      ))
      or (tc ? 'regions' and jsonb_array_length(tc->'regions') > 0 and (
        prof.region is null or not exists (
          select 1 from jsonb_array_elements_text(tc->'regions') rg where rg = prof.region
        )
      ))
      or (tc ? 'age_min' and (v_age is null or v_age < (tc->>'age_min')::integer))
      or (tc ? 'age_max' and (v_age is null or v_age > (tc->>'age_max')::integer))
      or (tc ? 'income_ranges' and jsonb_array_length(tc->'income_ranges') > 0 and (
        prof.income_range is null or not exists (
          select 1 from jsonb_array_elements_text(tc->'income_ranges') inc where inc = prof.income_range
        )
      ))
      or (tc ? 'education_levels' and jsonb_array_length(tc->'education_levels') > 0 and (
        prof.education_level is null or not exists (
          select 1 from jsonb_array_elements_text(tc->'education_levels') ed where ed = prof.education_level
        )
      ))
      or (tc ? 'occupations' and jsonb_array_length(tc->'occupations') > 0 and (
        prof.occupations is null or not exists (
          select 1 from jsonb_array_elements_text(tc->'occupations') occ where occ = any(prof.occupations)
        )
      ))
      or (tc ? 'interests' and jsonb_array_length(tc->'interests') > 0 and (
        prof.interests is null or not exists (
          select 1 from jsonb_array_elements_text(tc->'interests') intr where intr = any(prof.interests)
        )
      ))
    then
      return jsonb_build_object('state', 'ineligible');
    end if;
  end if;

  -- Allow `is_screening`, `randomize_options`, and `config_json` with `expected_option_values` only.
  if exists (select 1 from public.quotas where survey_version_id = v.id and criteria_json <> '{}')
    or exists (
      select 1 from public.survey_sections ss
      join public.questions x on x.section_id = ss.id
      where ss.survey_version_id = v.id
        and (coalesce(x.config_json, '{}'::jsonb) - 'expected_option_values') <> '{}'::jsonb
    )
  then
    return jsonb_build_object('state', 'unsupported');
  end if;

  -- Respondent-safe snapshot (NEVER includes expected_option_values).
  select jsonb_agg(
    jsonb_build_object(
      'id', x.id,
      'text', x.text,
      'description', x.description,
      'question_type', x.question_type,
      'is_required', x.is_required,
      'randomize_options', x.randomize_options,
      'question_options', coalesce(
        (select jsonb_agg(jsonb_build_object('id', o.id, 'label', o.label) order by o.sort_order, o.id)
         from public.question_options o where o.question_id = x.id),
        '[]'::jsonb
      )
    )
    order by ss.sort_order, ss.id, x.sort_order, x.id
  ) into qs
  from public.survey_sections ss
  join public.questions x on x.section_id = ss.id
  where ss.survey_version_id = v.id;

  if qs is null or exists (
    select 1 from jsonb_array_elements(qs) x
    where x->>'question_type' in ('single_choice', 'multiple_choice')
      and jsonb_array_length(x->'question_options') = 0
  ) then
    return jsonb_build_object('state', 'unsupported');
  end if;

  if r.id is null then
    if p_action = 'start' then
      perform public.release_expired_quota_reservations();
    end if;
    if p_action = 'read' and exists (
      select 1 from public.quotas
      where survey_version_id = v.id
        and criteria_json = '{}'
        and (
          reserved_count + completed_count < target_count
          or exists (
            select 1 from public.survey_responses old_r
            where old_r.quota_id = quotas.id
              and old_r.status = 'STARTED'
              and old_r.reservation_expires_at < n
          )
        )
    ) then
      return jsonb_build_object('state', 'ready', 'version', v.id);
    end if;
    if p_action = 'read' then
      return jsonb_build_object('state', 'full');
    end if;

    select id into quota
    from public.quotas
    where survey_version_id = v.id
      and criteria_json = '{}'
      and reserved_count + completed_count < target_count
    order by id
    limit 1
    for update;

    if quota is null then
      return jsonb_build_object('state', 'full');
    end if;
    if p_consent is distinct from v.consent_version or p_version is distinct from v.id then
      return jsonb_build_object('state', 'stale');
    end if;

    n := clock_timestamp();
    if s.end_at <= n then
      return jsonb_build_object('state', 'closed');
    end if;

    insert into public.survey_responses (
      survey_id, survey_version_id, quota_id, pseudonym_id,
      attempt_number, started_at, reservation_expires_at
    ) values (
      s.id, v.id, quota, prof.pseudonym_id, 1, n,
      least(
        s.end_at,
        n + make_interval(mins => coalesce(
          (select value_json::integer from public.system_configs where key = 'quota_reservation_minutes'),
          30
        ))
      )
    )
    returning id into rid;

    update public.quotas set reserved_count = reserved_count + 1, updated_at = n where id = quota;
    insert into public.participant_consents (survey_version_id, pseudonym_id, consent_version)
      values (v.id, prof.pseudonym_id, v.consent_version) returning id into cid;
    insert into identity_vault.sandbox_attempts (response_id, survey_id, person_key, consent_id)
      values (rid, s.id, person, cid) returning * into a;
    select * into r from public.survey_responses where id = rid;
  end if;

  if p_action in ('save', 'submit') then
    if jsonb_typeof(p_answers) is distinct from 'object'
      or octet_length(p_answers::text) > 256000
      or exists (
        select 1 from jsonb_object_keys(p_answers) k
        where not exists (select 1 from jsonb_array_elements(qs) x where x->>'id' = k)
      )
    then
      raise exception 'invalid_answer';
    end if;

    for q in select * from jsonb_array_elements(qs) loop
      val := p_answers->(q->>'id');
      if val is null or val = '[]' or (jsonb_typeof(val) = 'string' and btrim(val#>>'{}') = '') then
        if p_action = 'submit' and (q->>'is_required')::boolean then
          raise exception 'invalid_answer';
        end if;
        p_answers := p_answers - (q->>'id');
        continue;
      end if;
      if q->>'question_type' = 'multiple_choice' then
        if jsonb_typeof(val) <> 'array' then
          raise exception 'invalid_answer';
        end if;
        if jsonb_array_length(val) <> (
          select count(distinct o->>'id')
          from jsonb_array_elements(q->'question_options') o
          where val ? (o->>'id')
        ) then
          raise exception 'invalid_answer';
        end if;
      elsif jsonb_typeof(val) <> 'string' or length(val#>>'{}') > 5000 then
        raise exception 'invalid_answer';
      elsif q->>'question_type' = 'single_choice' and not exists (
        select 1 from jsonb_array_elements(q->'question_options') o where o->'id' = val
      ) then
        raise exception 'invalid_answer';
      elsif q->>'question_type' = 'yes_no' and val#>>'{}' not in ('yes', 'no') then
        raise exception 'invalid_answer';
      elsif q->>'question_type' in ('rating', 'number') and val#>>'{}' !~ '^-?[0-9]+([.][0-9]+)?$' then
        raise exception 'invalid_answer';
      elsif q->>'question_type' = 'date' and (
        val#>>'{}' !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
        or (val#>>'{}')::date::text <> val#>>'{}'
      ) then
        raise exception 'invalid_answer';
      end if;
    end loop;

    if p_action = 'submit' then
      v_duration := greatest(0, extract(epoch from n - r.started_at)::integer);
      v_q_count := jsonb_array_length(qs);

      insert into public.response_answers (response_id, question_id, answer_json)
        select r.id, key::uuid, value from jsonb_each(p_answers);

      update public.quotas
        set reserved_count = greatest(0, reserved_count - 1),
            completed_count = completed_count + 1,
            updated_at = n
        where id = r.quota_id;

      -- Build internal question metadata with screening config & option values for server-side quality check.
      select jsonb_agg(
        jsonb_build_object(
          'id', x.id,
          'question_type', x.question_type,
          'is_screening', x.is_screening,
          'expected_option_values', coalesce(x.config_json->'expected_option_values', '[]'::jsonb),
          'options', coalesce(
            (select jsonb_agg(jsonb_build_object('id', o.id, 'value', o.value) order by o.sort_order, o.id)
             from public.question_options o where o.question_id = x.id),
            '[]'::jsonb
          )
        )
        order by ss.sort_order, ss.id, x.sort_order, x.id
      ) into qs_internal
      from public.survey_sections ss
      join public.questions x on x.section_id = ss.id
      where ss.survey_version_id = v.id;

      -- Evaluate automated quality signals: failed_screening + straight_lining
      for q in select * from jsonb_array_elements(coalesce(qs_internal, '[]'::jsonb)) loop
        val := p_answers->(q->>'id');

        -- 1. Screening / Attention Check
        if (q->>'is_screening')::boolean then
          v_expected_vals := q->'expected_option_values';
          if jsonb_typeof(v_expected_vals) = 'array' and jsonb_array_length(v_expected_vals) > 0 then
            select array_agg(distinct elem) into v_expected_arr
            from jsonb_array_elements_text(v_expected_vals) elem;

            if q->>'question_type' = 'multiple_choice' then
              if val is null or jsonb_typeof(val) <> 'array' then
                v_failed_screening := v_failed_screening + 1;
              else
                select coalesce(array_agg(distinct coalesce(
                  (select o->>'value' from jsonb_array_elements(q->'options') o where o->>'id' = picked limit 1),
                  picked
                )), '{}'::text[]) into v_chosen_vals
                from jsonb_array_elements_text(val) picked;

                if not (v_chosen_vals @> v_expected_arr and v_expected_arr @> v_chosen_vals) then
                  v_failed_screening := v_failed_screening + 1;
                end if;
              end if;
            elsif q->>'question_type' in ('single_choice', 'yes_no') then
              v_chosen_val := case
                when val is not null and jsonb_typeof(val) = 'string' then
                  coalesce(
                    (select o->>'value' from jsonb_array_elements(q->'options') o where o->>'id' = (val#>>'{}') limit 1),
                    val#>>'{}'
                  )
                else ''
              end;
              if not (v_chosen_val = any(v_expected_arr)) then
                v_failed_screening := v_failed_screening + 1;
              end if;
            end if;
          end if;
        end if;

        -- 2. Straight-lining tracking
        if val is not null and jsonb_typeof(val) = 'string' and btrim(val#>>'{}') <> '' then
          v_comp_key := null;
          if q->>'question_type' = 'rating' then
            v_comp_key := 'rating:' || btrim(val#>>'{}');
          elsif q->>'question_type' = 'single_choice' and jsonb_array_length(q->'options') >= 3 then
            select ord::integer - 1 into v_opt_idx
            from jsonb_array_elements(q->'options') with ordinality as t(opt, ord)
            where opt->>'id' = (val#>>'{}') or opt->>'value' = (val#>>'{}')
            limit 1;
            if v_opt_idx is not null then
              v_comp_key := 'pos:' || v_opt_idx::text;
            end if;
          end if;

          if v_comp_key is not null then
            v_comp_count := v_comp_count + 1;
            if v_comp_first is null then
              v_comp_first := v_comp_key;
            elsif v_comp_first <> v_comp_key then
              v_comp_all_same := false;
            end if;
          end if;
        end if;
      end loop;

      if v_failed_screening > 0 then
        v_quality_score := greatest(0, v_quality_score - 50);
        v_auto_flagged := true;
        insert into public.quality_flags (
          response_id, signal_type, reason_code, severity, metadata_json, raised_by, status
        ) values (
          r.id, 'automated', 'failed_screening', 'high',
          jsonb_build_object('failedCount', v_failed_screening), 'system', 'OPEN'
        );
      end if;

      v_min_expected_sec := greatest(8, ceil(v_q_count * 2.5)::integer);
      if v_q_count >= 4 and v_duration < v_min_expected_sec then
        v_quality_score := greatest(0, v_quality_score - 35);
        v_auto_flagged := true;
        insert into public.quality_flags (
          response_id, signal_type, reason_code, severity, metadata_json, raised_by, status
        ) values (
          r.id, 'automated', 'speeding_extreme', 'high',
          jsonb_build_object('durationSeconds', v_duration, 'minExpectedSeconds', v_min_expected_sec), 'system', 'OPEN'
        );
      end if;

      if v_comp_count >= 5 and v_comp_all_same then
        v_quality_score := greatest(0, v_quality_score - 30);
        v_auto_flagged := true;
        insert into public.quality_flags (
          response_id, signal_type, reason_code, severity, metadata_json, raised_by, status
        ) values (
          r.id, 'automated', 'straight_lining', 'medium',
          jsonb_build_object('matchedQuestions', v_comp_count, 'pattern', v_comp_first), 'system', 'OPEN'
        );
      end if;

      update public.survey_responses
        set status = case when v_auto_flagged then 'UNDER_REVIEW' else 'SUBMITTED' end,
            submitted_at = n,
            reservation_released_at = n,
            duration_seconds = v_duration,
            quality_score = v_quality_score,
            updated_at = n
        where id = r.id;

      return jsonb_build_object('state', 'submitted');
    end if;

    update identity_vault.sandbox_attempts
      set draft = p_answers,
          revision = revision + 1
      where response_id = r.id
      returning * into a;
  end if;

  return jsonb_build_object(
    'state', 'draft',
    'revision', a.revision,
    'answers', a.draft,
    'expires', r.reservation_expires_at,
    'snapshot', jsonb_build_object(
      'responseId', r.id,
      'version', v.id,
      'consent', v.consent_content_snapshot,
      'consentVersion', v.consent_version,
      'questions', qs
    )
  );
end;
$$;

revoke all on function public.sandbox_response(uuid, uuid, text, uuid, text, integer, jsonb) from public, anon, authenticated;
grant execute on function public.sandbox_response(uuid, uuid, text, uuid, text, integer, jsonb) to service_role;
