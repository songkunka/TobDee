import { exercisePublication } from './publication.mjs';
// Run as a non-root user on Unix with initdb, pg_ctl and psql on PATH: node tests/database/response-race.mjs
// Fresh local PostgreSQL cluster, no dotenv, Supabase client or hosted connection.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import assert from 'node:assert/strict';
import { exerciseEditor } from './survey-editor.mjs';

const run = promisify(execFile);
// Never inherit PGHOST, PGSERVICE, DATABASE_URL or an existing cluster.
const dir = mkdtempSync('/tmp/tobdee-race-');
const cluster = dir + '/data';
const options = { env: { PATH: process.env.PATH, HOME: dir, LC_ALL: 'C' } };
const sql = async query => (await run('psql', [
  '-XAtq', '-h', dir, '-p', '5432', '-U', 'tester', '-d', 'postgres',
  '-v', 'ON_ERROR_STOP=1', '-c', query,
], options)).stdout.trim();
let started = false;
try {
  await run('initdb', ['-D', cluster, '-U', 'tester', '-A', 'trust', '-E', 'UTF8'], options);
  await run('pg_ctl', ['-D', cluster, '-l', dir + '/server.log', '-w',
    '-o', "-c listen_addresses='' -k " + dir, 'start'], options);
  started = true;
  await exercise();
} finally {
  if (started) await run('pg_ctl', ['-D', cluster, '-w', 'stop'], options);
  rmSync(dir, { recursive: true });
}

async function exercise() {
  const migration = name => readFileSync('supabase/migrations/full_platform/' + name + '.sql', 'utf8');
  const core = migration('20261213000002_step4_researcher_core');
  const answers = migration('20261213000004_step6_quality_appeals');
  const foundation = migration('20261213000001_step1_foundation');
  const table = name => {
    const start = foundation.indexOf('create table if not exists ' + name + ' (');
    assert.ok(start >= 0);
    return foundation.slice(start, foundation.indexOf(');', start) + 2);
  };
  await sql(`
    create schema auth;
    create schema identity_vault;
    create role anon;
    create role authenticated;
    create role service_role;
    create table auth.users(id uuid primary key);
    create table public.ethics_policies(category text primary key);
    insert into public.ethics_policies values ('test');
    create table public.system_configs(key text primary key, value_json jsonb);
    ${table('identity_vault.user_identities')}
    ${table('public.respondent_profiles')}
    ${core.split('-- 6. ROW LEVEL SECURITY')[0]}
    ${answers.split('create table if not exists public.quality_flags')[0]}
  `);
  await sql(migration('20261220000101_sandbox_response'));
  const [owner, actor, twin, young, other, third, fourth, project, survey, version, section, question] =
    Array.from({ length: 12 }, () => randomUUID());
  for (const user of [owner, actor, twin, young, other, third, fourth]) {
    await sql(`
      insert into auth.users values ('${user}');
      insert into public.respondent_profiles(user_id,birth_year,age_confirmed_18_plus)
        values ('${user}',extract(year from now())::int-${user === young ? 17 : 32},true);
      insert into identity_vault.user_identities(user_id,legal_verification_status,duplicate_signal_hash)
        values ('${user}','mock_verified','${user === twin ? actor : user}');
    `);
  }
  await sql(`
    insert into research_projects(id,owner_id,title,category,status)
      values ('${project}','${owner}','test','test','PUBLISHED');
    insert into surveys(id,project_id) values ('${survey}','${project}');
    insert into survey_versions(id,survey_id,version_number,status,consent_content_snapshot,
      reward_satang_snapshot,platform_fee_bps_snapshot,platform_fee_satang_snapshot,total_cost_per_response_satang,is_locked)
      values ('${version}','${survey}',1,'PUBLISHED','test',0,0,0,0,true);
    insert into survey_sections(id,survey_version_id,title) values ('${section}','${version}','test');
    insert into questions(id,section_id,question_type,text) values ('${question}','${section}','short_text','test');
    insert into quotas(survey_version_id,label,target_count) values ('${version}','all',2);
  `);
  const call = async (user, action = 'start', rev = 1, text = 'test') =>
    JSON.parse(await sql(`select public.sandbox_response('${user}','${survey}','${action}',
      '${version}','1.0',${rev},'{"${question}":"${text}"}')`));
  assert.equal((await call(owner)).state, 'blocked');
  assert.equal((await call(young)).state, 'age');
  await sql(`insert into target_criteria(survey_version_id,criteria_json) values ('${version}','{"province":"bangkok"}')`);
  assert.equal((await call(actor)).state,'ineligible');
  await sql("update respondent_profiles set province='bangkok'");
  const race = await Promise.all(Array.from({length: 8}, () => call(actor)));
  assert.ok(race.every(x => x.state === 'draft'));
  assert.equal(await sql('select count(*) from participant_consents'), '1');
  assert.equal(await sql('select reserved_count from quotas'), '1');
  assert.equal((await call(twin)).state, 'blocked');
  await call(actor,'save');
  assert.equal((await call(actor,'save')).revision, 2);
  assert.equal((await call(actor,'save',1,'different')).state, 'stale');
  assert.equal((await call(actor,'read')).answers[question], 'test');
  assert.equal(await sql('select count(*) from response_answers'), '0');
  await call(other);
  assert.equal((await call(other,'withdraw')).state, 'withdrawn');
  assert.equal((await call(other)).state, 'withdrawn');
  await call(third);
  await sql("update survey_responses set reservation_expires_at=now()-interval '1 second' where status='STARTED' and pseudonym_id=(select pseudonym_id from respondent_profiles where user_id='"+third+"')");
  assert.equal((await call(third)).state, 'expired');
  assert.equal((await call(third)).state, 'expired');
  await call(fourth);
  await sql(`update survey_versions set status='ARCHIVED';
    insert into survey_versions(survey_id,version_number,status,consent_content_snapshot,
      reward_satang_snapshot,platform_fee_bps_snapshot,platform_fee_satang_snapshot,total_cost_per_response_satang,is_locked)
      values ('${survey}',2,'PUBLISHED','new',0,0,0,0,true)`);
  assert.equal((await call(actor)).snapshot.version,version);
  const results = await Promise.all(Array.from({length: 8}, () => call(actor,'submit',2)));
  assert.ok(results.every(x => x.state === 'submitted'));
  assert.equal((await call(actor)).state,'submitted');
  assert.equal(await sql('select count(*) from response_answers'),'1');
  assert.equal(await sql('select reserved_count,completed_count from quotas'),'1|1');
  console.log('Response transaction tests passed');
  await exerciseEditor({ sql, migration, owner, actor, project, survey, question });
  await exercisePublication({sql,migration,owner,actor});
}
