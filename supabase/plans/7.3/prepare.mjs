// Offline compiler for the checked-in TobDee SQL dialect. No DB driver, network or env input.
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const here = fileURLToPath(new URL('./',import.meta.url));
const read = name => readFileSync(here+name,'utf8').replaceAll('\r\n','\n');
const check = process.argv.includes('--check');
function emit(name,text) {
  text=text.trimEnd()+'\n';
  if(check) assert.equal(read(name)===text,true,'stale '+name);
  else writeFileSync(here+name,text);
}
const root='../../migrations/full_platform/';
const names=readdirSync(here+root).filter(n=>n.endsWith('.sql')).sort();
assert.equal(names.length,9,'Review migration order');
const raw=names.map(n=>read(root+n));
const compat=read('../../phase1_compat.sql');
const phase1=read('../../migrations/202612130001_phase1_core.sql');
const observed = Object.fromEntries(read('observed-public.txt').trim().split('\n').map(line=>{
  const [name,...fields]=line.split(' ');
  return [name,fields];
}));
const rpc=JSON.parse(read('observed-rpc.json'));
const parts = raw.slice(0,5);
// Omit the retired table entirely; never execute the legacy CASCADE.
function omit(sql,start,end){
  const a=sql.indexOf(start), b=sql.indexOf(end,a);
  assert.ok(a>=0 && b>a,start);
  return sql.slice(0,a)+sql.slice(b);
}
parts[0]=omit(parts[0],'create table if not exists public.researcher_profiles','-- 4. SYSTEM CONFIGS');
parts[3]=omit(parts[3],'create policy "respondent_inserts_own_answers"','create policy "admin_or_owner_reads_quality_flags"');
const bridge=omit(compat,'drop policy if exists "users_self_assign_safe_roles"','alter table public.respondent_profiles');
const unified=raw[5].split('drop table')[0].replace(/^--.*\n/gm,'');
assert.ok(unified.includes('advisor_name'));
const clean = sql=>sql.replace(/^drop (policy|trigger) if exists .*;\n/gmi,'')
  .replace(/^create or replace function /gmi,'create function ')
  .replace(/^begin;\s*$|^commit;\s*$/gmi,'');
const baseline=clean([...parts,bridge,unified].join('\n'))
  .replace('create extension if not exists pgcrypto;', '-- Uses built-in gen_random_uuid and sha256 on modern Supabase PostgreSQL.');
const overlay=clean(raw.slice(6).join('\n'));
const types={integer:'int32',bigint:'int64'};
const fields={};
function column(table,str) {
  const m=str.trim().match(/^(\w+) (uuid|text\[\]|text|jsonb|boolean|integer|bigint|date|timestamptz|numeric)(?:\(\d+,\s*\d+\))?(?=\s|,|$)/i);
  if(!m)return;
  const [,name,type]=m;
  const fk=str.match(/references public\.(\w+)\s*\((\w+)\)/i);
  fields[table].push(name+':'+(types[type]??type)+(/not null|primary key/i.test(str)?'!':'')+
    (/primary key/i.test(str)?'*':'')+(fk?'>'+fk[1]+'.'+fk[2]:''));
}
for(const [,table,def] of baseline.matchAll(/create table if not exists public\.(\w+) \(([\s\S]*?)\n\);/gi)){
  fields[table]=[];
  for(const line of def.split('\n')) column(table,line);
}
for(const [,table,body] of baseline.matchAll(/alter table public\.(\w+)([^;]*);/gi)){
  for(const [,def] of body.matchAll(/add column if not exists (.*)/gi))column(table,def);
}
const tables=Object.keys(fields).sort();
assert.equal(tables.length,33);
const diff=['# Public schema comparison','',
  'Observed via REST OpenAPI (service role, metadata only). Expected from the curated full platform + compatibility + unified columns. Order ignored.',
  'Tokens: column:type, ! required, * primary key hint, > public FK hint. Auth FKs, defaults, CHECK, predicates, precision and grants require catalog verification.',
  '', '| Table | Expected | Observed | Missing or changed | Extra or changed |','|---|---:|---:|---|---|'];
let differences=0;
for(const name of [...new Set([...tables,...Object.keys(observed)])]){
  const a=fields[name]??[], b=observed[name]??[];
  const minus=a.filter(v=>!b.includes(v)), plus=b.filter(v=>!a.includes(v));
  if(minus.length||plus.length)differences++;
  diff.push('| '+[name,a.length,b.length,minus.join(', ')||'—',plus.join(', ')||'—'].join(' | ')+' |');
}
const all=baseline+'\n'+overlay;
const matches=(s,re)=>Array.from(s.matchAll(re),m=>m[1]);
diff.push('','## Function inventory','','| Name | Expected argument names | REST metadata |','|---|---|---|');
for(const [,name,args] of all.matchAll(/create function public\.(\w+)\(([^)]*)\)/gi)){
  const keys=args.split(',').map(a=>a.trim().split(/\s/)[0]).filter(Boolean).sort();
  diff.push('| '+[name,keys.join(', '),!rpc[name]?'not advertised':JSON.stringify(keys)===JSON.stringify(rpc[name])?'names match':'review'].join(' | ')+' |');
}
diff.push('','## Source inventory','','| Source | Tables | CHECK | Indexes (explicit) | Triggers | Policies created |','|---|---|---:|---|---|---:|');
for(const [file,sql] of [['phase1_core',phase1],...names.map((n,i)=>[n,raw[i]]),['phase1_compat',compat]]){
  diff.push('| '+[file,matches(sql,/^create table (?:if not exists )?([\w.]+)/gmi).join(', '),
    (sql.match(/(?<!with )\bcheck\s*\(/gi)??[]).length,
    matches(sql,/^create (?:unique )?index (?:if not exists )?(\w+)/gmi).join(', '),
    matches(sql,/^create trigger (\w+)/gmi).join(', '),(sql.match(/^create policy /gmi)??[]).length].join(' | ')+' |');
}
diff.push('','## Phase 1 legacy fields compared by name only','');
for(const [,name,body] of phase1.matchAll(/CREATE TABLE public\.(\w+) \(([\s\S]*?)\n\);/g)){
  const keys=matches(body,/^  (\w+) (?!\()/gm);
  diff.push('- '+name+' — absent from REST: '+(keys.filter(k=>!observed[name]?.some(c=>c.startsWith(k+':'))).join(', ')||'none')+
    '. Additional in REST: '+(observed[name]?.map(c=>c.split(':')[0]).filter(k=>!keys.includes(k)).join(', ')||'none'));
}
diff.push('','## Policies in the proposed public schema (definitions in new.sql)','');
for (const [,policy,table] of all.matchAll(/create policy "?(\w+)"?\s+on public\.(\w+)/gi)) diff.push('- '+table+' / '+policy);
emit('diff.md',diff.join('\n'));
console.log('tables',tables.length,'fields',Object.values(fields).flat().length,'different tables',differences);

// Compiled scripts are mutually exclusive. The SQL runner must stop on error.
// The project label is only an operator interlock, not proof of database identity.
assert.equal(differences,0,'review observed drift first');
const q = x => "'"+x.replaceAll("'","''")+"'";
const start = label => `-- GENERATED by prepare.mjs. REVIEW ONLY. No automatic application.
-- Requires an independently confirmed target and a separate authorization.
begin;
set local lock_timeout = '3s';
set local statement_timeout = '60s';
set local search_path = pg_catalog, public;
do $guard$
begin
  if current_setting('tobdee.approved_plan',true) is distinct from '${label}' then
    raise exception 'Unapproved target or migration plan';
  end if;
  if to_regclass('auth.users') is null or to_regprocedure('auth.uid()') is null then
    raise exception 'Supabase auth schema required';
  end if;
end;
$guard$;
`;
const stop='\n-- Intentionally discard this rehearsal. No automatic commit.\nrollback;\n';
const sqlTypes={int32:'integer',int64:'bigint',timestamptz:'timestamp with time zone'};
const values=tables.flatMap(table=>fields[table].map(token=>{
  const [,key,type,nn,pk]=token.match(/^(\w+):([\w\[\]]+)(!?)(\*?)/);
  return '('+[q(table),q(key),q(sqlTypes[type]??type),!!nn,!!pk].join(',')+')';
})).join(',\n');
const requiredIndexes=matches(baseline,/^create (?:unique )?index if not exists (\w+)/gmi);
const verify=`
do $baseline$
declare bad text;
begin
  with expected(tbl,col,typ,nn,pk) as (values
${values}
  )
  select e.tbl||'.'||e.col into bad from expected e
  left join pg_class c on c.relnamespace='public'::regnamespace and c.relname=e.tbl
  left join pg_attribute a on a.attrelid=c.oid and a.attname=e.col and a.attnum>0 and not a.attisdropped
  where a.attnum is null or c.relkind<>'r' or not c.relrowsecurity
    or a.atttypid<>to_regtype(e.typ) or a.attnotnull<>e.nn
    or e.pk <> exists(select from pg_constraint k where k.conrelid=c.oid and k.contype='p' and a.attnum=any(k.conkey))
  limit 1;
  if bad is not null then raise exception 'Column, PK or RLS mismatch: %',bad; end if;
  if to_regclass('identity_vault.user_identities') is null or to_regclass('identity_vault.payout_accounts') is null
    or to_regprocedure('public.has_role(uuid,text)') is null
    or to_regprocedure('public.post_double_entry_tx(text,text,text,text,text,uuid,jsonb,jsonb)') is null
    or to_regprocedure('public.reserve_quota_slot(uuid,uuid,uuid,uuid,integer)') is null
    then raise exception 'Missing private tables or baseline RPC'; end if;
  if exists(select from unnest(array[${requiredIndexes.map(q)}]) x(idx)
    where not exists(select from pg_index i where i.indexrelid=to_regclass('public.'||idx)
      and i.indisvalid and i.indisready and (idx not like 'uq_%' or i.indisunique)))
    then raise exception 'Missing or invalid base index'; end if;
  if not exists(select from pg_trigger where tgrelid='public.audit_logs'::regclass
      and tgname='trg_audit_logs_immutable' and tgenabled in ('O','A'))
    or not exists(select from pg_trigger where tgrelid='public.ledger_entries'::regclass
      and tgname='trg_ledger_entries_immutable' and tgenabled in ('O','A'))
    then raise exception 'Missing audit/ledger protection'; end if;
end;
$baseline$;
`;
const empty=`
do $fresh$
begin
  if to_regnamespace('identity_vault') is not null or exists(
    select from pg_class where relnamespace='public'::regnamespace and relkind in ('r','p','v','m','f'))
    or exists(select from pg_proc where pronamespace='public'::regnamespace and proname in
      (${matches(all,/create function public\.(\w+)/gi).map(q)}))
    then raise exception 'Not an empty application schema'; end if;
end;
$fresh$;
`;
const tablesSql=tables.map(n=>'public.'+n).join(',\n');
const freshGrants=`
-- No dependency on default public-schema grants in a new project.
grant usage on schema public to authenticated,service_role;
revoke all on ${tablesSql} from public,anon,authenticated;
grant select,insert,update,delete on ${tablesSql} to service_role;
grant select on ${tablesSql} to authenticated;
grant insert (id,display_name,accepted_terms_version,accepted_terms_at,acknowledged_privacy_version,
  acknowledged_privacy_at,marketing_opt_in,has_seen_creator_onboarding) on public.users to authenticated;
grant update(id,display_name,accepted_terms_version,accepted_terms_at,acknowledged_privacy_version,
  acknowledged_privacy_at,marketing_opt_in,has_seen_creator_onboarding,updated_at) on public.users to authenticated;
grant insert,update on public.respondent_profiles,public.research_projects to authenticated;
grant insert on public.surveys,public.survey_versions,public.ethics_documents,public.ai_reviews,
  public.erasure_requests,public.appeals,public.quality_flags to authenticated;
-- Use OLD/NEW instead of a policy querying its own table. Keep the foundation's self-declared check.
create function identity_vault.guard_profile_age() returns trigger
language plpgsql set search_path=pg_catalog as $$
begin
  if current_user <> 'authenticated' then return new; end if;
  if new.pseudonym_id is distinct from old.pseudonym_id or
    ((new.birth_year is distinct from old.birth_year or
      new.age_confirmed_18_plus is distinct from old.age_confirmed_18_plus) and
      exists(select from public.identity_verifications where user_id=old.user_id and status='verified'))
    then raise exception 'Profile fields protected'; end if;
  return new;
end;
$$;
revoke all on function identity_vault.guard_profile_age() from public,anon,authenticated;
create trigger guard_profile_age before update on public.respondent_profiles
  for each row execute function identity_vault.guard_profile_age();
`;
const trialSigs=matches(overlay,/^grant execute on function (public\.\w+\([^)]+\))/gmi);
assert.equal(trialSigs.length,5);
const common=`
-- Stop on duplicate names, including overloads. Do not replace unknown functions.
do $clean$
begin
  if to_regclass('identity_vault.sandbox_attempts') is not null or
     exists(select from pg_proc where pronamespace='public'::regnamespace
       and proname in (${matches(overlay,/create function public\.(\w+)/gi).map(q)}))
    then raise exception 'Partial installation or drift: compare definitions before retry'; end if;
end;
$clean$;
`+overlay+`
-- Constrain direct changes to versioned content even if old permissive policies remain.
revoke insert,update,delete on public.survey_sections,public.questions,public.question_options
  from public,anon,authenticated;
revoke all on function identity_vault.clean_sandbox_attempt() from public,anon,authenticated;
do $verify$
declare sig text;
begin
  foreach sig in array array[${trialSigs.map(q)}] loop
    if to_regprocedure(sig) is null or has_function_privilege('anon',sig,'execute')
       or has_function_privilege('authenticated',sig,'execute')
       or not has_function_privilege('service_role',sig,'execute')
       then raise exception 'Unexpected function ACL: %',sig; end if;
  end loop;
  if has_table_privilege('authenticated','public.response_answers','insert') or
     not exists(select from pg_class where oid='identity_vault.sandbox_attempts'::regclass and relrowsecurity)
    then raise exception 'Unsafe answer or vault privileges'; end if;
end;
$verify$;
`;
const indexes=`
-- Two additive compatibility indexes. A left prefix on user_roles already covers user_id.
create index idx_identity_verifications_user_id on public.identity_verifications(user_id);
create index idx_audit_logs_actor_created on public.audit_logs(actor_id,created_at desc);
comment on index public.idx_identity_verifications_user_id is 'tobdee-73-managed-index';
comment on index public.idx_audit_logs_actor_created is 'tobdee-73-managed-index';
`;
const undoIndexes=`
-- Only the two tagged, non-unique, non-constraint indexes. Never cascade.
do $undo$
declare rec record;
begin
  for rec in select * from (values
    ('public.idx_identity_verifications_user_id','public.identity_verifications'),
    ('public.idx_audit_logs_actor_created','public.audit_logs')
  ) as planned(idx,tbl) loop
    if not exists(select from pg_index where indexrelid=to_regclass(rec.idx)
      and indrelid=to_regclass(rec.tbl) and not indisunique and not indisprimary
      and obj_description(indexrelid,'pg_class')='tobdee-73-managed-index')
      then raise exception 'Index was not installed by this plan'; end if;
  end loop;
end;
$undo$;
drop index public.idx_identity_verifications_user_id, public.idx_audit_logs_actor_created restrict;
`;
const plans={
  'undo-indexes.sql':start('undo-existing-indexes')+undoIndexes+stop,
  'new.sql':start('empty-staging')+empty+baseline+freshGrants+verify+indexes+common+stop,
  'existing.sql':start('existing-indexes-only')+verify+indexes+stop,
  'clone.sql':start('isolated-staging-copy')+verify+common+stop,
  'pause.sql':start('pause-staging')+trialSigs.map(sig=>'revoke execute on function '+sig+' from service_role;').join('\n')+stop,
};
for(const [name,body] of Object.entries(plans)){
  const outer=body.replace(/^--.*$/gm,'').replace(/\$([a-z]*)\$[\s\S]*?\$\1\$/gi,'');
  assert.doesNotMatch(outer,/^\s*(?:drop (?!index public\.idx_identity_verifications_user_id, public\.idx_audit_logs_actor_created restrict;)|delete|truncate|update|commit|create or replace)\b/gmi);
  assert.equal(matches(outer,/^(begin;)/gmi).length,1);
  assert.equal(matches(outer,/^(rollback;)/gmi).length,1);
  assert.equal((body.match(/\$\$/g)??[]).length%2,0);
  emit(name,body);
}
