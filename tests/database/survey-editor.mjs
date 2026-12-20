// Called by response-race.mjs in the same disposable cluster, after a respondent
// has submitted against archived v1 and v2 has been published.
import assert from 'node:assert/strict';

export async function exerciseEditor({ sql, migration, owner, actor, project, survey, question }) {
  await sql(migration('20261213000003_step5_ai_ethics_gate').split('-- 3. ROW LEVEL SECURITY')[0]);
  await sql(migration('20261220000201_save_survey_draft'));
  const read = async () => JSON.parse(await sql(`
    select row_to_json(v) from survey_versions v where survey_id='${survey}' order by version_number desc limit 1`));
  const published = await read();
  const payload = {
    consent_version:'2', consent_content_snapshot:'test', estimated_minutes:7,
    sections:[{title:'Section', description:'', sort_order:0, questions:[{
      question_type:'single_choice', text:'Original', description:'', is_required:true,
      is_screening:false, randomize_options:false, config_json:{}, sort_order:0,
      options:[{label:'First',value:'a',sort_order:0},{label:'Last',value:'b',sort_order:1}],
    }]}],
  };
  const save = async (user, version, draft) => JSON.parse(await sql(`
    select public.save_survey_draft('${user}', '${project}', '${version.id}',
      '${version.updated_at}', '${JSON.stringify(draft)}'::jsonb)`));
  await assert.rejects(save(actor, published, payload), /project_not_found/);
  const fork = await save(owner, published, payload);
  assert.equal(fork.createdNewVersion,true);
  const base = await read();
  assert.equal(base.status,'DRAFT');
  assert.equal(base.version_number,3);
  assert.equal(base.is_locked,false);
  await assert.rejects(save(owner, published, payload), /draft_conflict/);
  const invalid = structuredClone(payload);
  invalid.sections[0].questions[0].options[1].label = null;
  await assert.rejects(save(owner, base, invalid), /not-null constraint/);
  assert.deepEqual(await read(),base);
  assert.equal(await sql('select count(*) from question_options'),'2');
  const updated = structuredClone(payload);
  updated.sections[0].questions[0].text = 'Updated';
  updated.sections[0].questions[0].options[0].sort_order = 2;
  const concurrent = await Promise.allSettled([save(owner, base, updated),save(owner, base, updated)]);
  assert.equal(concurrent.filter(outcome => outcome.status === 'fulfilled').length,1);
  assert.equal((await read()).id,base.id);
  assert.equal(await sql("select string_agg(label,',' order by sort_order) from question_options"),'Last,First');
  assert.equal(await sql(`select count(*) from questions where text='Updated'`),'1');
  assert.deepEqual(JSON.parse(await sql(`select row_to_json(v) from survey_versions v where id='${published.id}'`)),published);
  assert.equal(await sql(`select count(*) from response_answers where question_id='${question}'`),'1');
  assert.equal(await sql(`select status from research_projects where id='${project}'`),'PUBLISHED');
  console.log('Survey editor transaction tests passed');
}
