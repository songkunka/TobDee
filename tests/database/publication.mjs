// Only called inside response-race.mjs's disposable PostgreSQL cluster.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';

export async function exercisePublication({sql,migration,owner,actor}) {
  const [p,s,v,section]=Array.from({length:4},()=>randomUUID());
  await sql(migration('20261213000005_step7_ledger_and_pdpa').split('-- 4. PDPA')[0]);
  await sql(`
    alter table ethics_policies add column requires_ec_irb boolean default false,
      add column required_doc_types text[] default '{}', add column is_blocked_in_mvp boolean default false;
    insert into research_projects(id,owner_id,title,category,is_first_project)
      values ('${p}','${owner}','sandbox','test',true);
    insert into surveys(id,project_id) values ('${s}','${p}');
    insert into survey_versions(id,survey_id,version_number,consent_content_snapshot,reward_satang_snapshot,
      platform_fee_bps_snapshot,platform_fee_satang_snapshot,total_cost_per_response_satang)
      values ('${v}','${s}',1,'test',0,3500,0,0);
    insert into survey_sections(id,survey_version_id,title) values ('${section}','${v}','test');
    insert into questions(section_id,question_type,text) values ('${section}','short_text','test');
  `);
  await sql(migration('20261220000301_sandbox_publication'));
  const revision=()=>sql(`select updated_at from survey_versions where id='${v}'`);
  const rev=await revision();
  const configure=user=>sql(`select configure_sandbox_survey('${p}','${user}','${v}','${rev}',1000,
    '{"province":"bangkok"}',3,'group')`);
  await assert.rejects(configure(actor));
  await configure(owner);
  await assert.rejects(configure(owner));
  const current=await revision();
  await sql(`insert into ai_reviews(project_id,survey_version_id,review_type,provider,model,prompt_version,output_json,created_by)
    values ('${p}','${v}','ethics','mock','mock','1','{}','${owner}')`);
  const publish=(status='PUBLISHED',previous='FUNDING_REQUIRED')=>sql(`select publish_sandbox_survey(
    '${p}','${owner}','${v}','${current}',4050,'${status}','${previous}')`);
  await assert.rejects(publish('PUBLISHED','DRAFT'),/admin/);
  await publish('ADMIN_REVIEW','DRAFT');
  await sql(`insert into admin_project_reviews(project_id,survey_version_id,decision,admin_id)
    values ('${p}','${v}','APPROVED_FOR_PLATFORM','${actor}');
    update research_projects set status='FUNDING_REQUIRED' where id='${p}'`);
  await assert.rejects(publish(),/INSUFFICIENT_BALANCE/);
  assert.equal(await sql(`select status from survey_versions where id='${v}'`),'DRAFT');
  await sql(`select post_double_entry_tx('topup','PROJECT_TOPUP','research_projects','${p}','sandbox','${owner}','{}',
    '[{"account_type":"external_clearing","owner_type":"external","owner_id":"sandbox_gateway","direction":"DEBIT","amount_satang":4050},
      {"account_type":"project_available","owner_type":"project","owner_id":"${p}","direction":"CREDIT","amount_satang":4050}]')`);
  const race=await Promise.allSettled([publish(),publish()]);
  assert.equal(race.filter(r=>r.status==='fulfilled').length,1);
  assert.equal(await sql(`select available_satang,reserved_satang from project_wallets where project_id='${p}'`),'0|4050');
  assert.equal(await sql(`select status,is_locked from survey_versions where id='${v}'`),'PUBLISHED|t');
}
