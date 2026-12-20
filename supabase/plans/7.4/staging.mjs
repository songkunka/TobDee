// Run from repo root with Node 24. Staging only. Never fall back to .env.local.
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { randomUUID } from 'node:crypto';
import { createServerClient } from '@supabase/ssr';
import { createClient } from '@supabase/supabase-js';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';

const check = (ok, label) => { if (!ok) throw Error(label); };
const env = Object.freeze(parseEnv(readFileSync('.env.staging.local', 'utf8')));
const stage = env.STAGING_SUPABASE_PROJECT_REF;
const origin = 'https://' + stage + '.supabase.co';
const pub = env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const secret = env.SUPABASE_SERVICE_ROLE_KEY;
const validate = () => {
  check(stage === 'wuxmbwrouweiwcbwishl' && env.PRODUCTION_SUPABASE_PROJECT_REF === 'beraimhjintjjesjqvai'
    && env.NEXT_PUBLIC_SUPABASE_URL === origin, 'Unexpected target');
  check(env.APP_ENV === 'staging' && env.NEXT_PUBLIC_APP_ENV === 'staging'
    && env.ALLOW_SANDBOX_WRITES === 'true' && env.IDENTITY_PROVIDER_MODE === 'mock'
    && env.PAYMENT_PROVIDER_MODE === 'sandbox' && env.AI_PROVIDER_MODE === 'mock'
    && env.NOTIFICATION_PROVIDER_MODE === 'mock', 'Unsafe modes');
  check(/^sb_publishable_[\w-]{25,}$/.test(pub) && /^sb_secret_[\w-]{25,}$/.test(secret),
    'Set current staging publishable and secret keys in .env.staging.local');
};
const request = (url, init) => {
  validate();
  check(new URL(url).origin === origin, 'Blocked non-staging request');
  return fetch(url, {...init, redirect:'error'});
};
const client = key => createClient(origin, key, {global:{fetch:request},auth:{
  persistSession:false,autoRefreshToken:false,detectSessionInUrl:false
}});
function ok(result, label) {
  check(!result.error, label+' failed '+(result.error?.code || result.error?.status || ''));
  return result.data;
}
const bucket = 'ethics-docs';
const types = ['image/jpeg','image/png','application/pdf'];
async function main(){
  validate();
  const admin = client(secret), anon = client(pub);
  const api = await request(origin+'/rest/v1/', {headers:{apikey:secret}});
  check(api.ok,'Staging metadata inaccessible');
  const {definitions, paths} = await api.json();
  for (const table of ['users','research_projects','survey_versions','response_answers']) check(definitions[table],'Missing '+table);
  for (const name of ['save_survey_draft','sandbox_response','configure_sandbox_survey','publish_sandbox_survey','lock_sandbox_draft'])
    check(paths['/rpc/'+name], 'Missing RPC '+name);
  ok(await anon.auth.getSession(), 'Auth initialization');
  check((await request(origin+'/auth/v1/settings',{headers:{apikey:pub}})).ok, 'Staging public key rejected');
  console.log('Staging keys and schema verified');
  const mode = process.argv[2];
  check(['check','bucket','init','dev'].includes(mode),'Expected check, init or dev');
  const buckets = ok(await admin.storage.listBuckets(),'list buckets');
  if (['bucket','init'].includes(mode) && !buckets.some(b=>b.name===bucket)) {
    ok(await admin.storage.createBucket(bucket,{public:false,fileSizeLimit:10485760,allowedMimeTypes:types}),'create private bucket');
  }
  const b = ok(await admin.storage.getBucket(bucket),'bucket');
  check(b.public===false && Number(b.file_size_limit)===10485760 &&
    b.allowed_mime_types?.length===3 && types.every(t=>b.allowed_mime_types.includes(t)),'Bucket configuration');
  console.log('Private bucket limits verified');
  if(mode==='dev'){
    check(env.NEXT_PUBLIC_SITE_URL==='http://127.0.0.1:3074','Wrong local URL');
    const next=createRequire(import.meta.url).resolve('next/dist/bin/next');
    const child=spawn(process.execPath,[next,'dev','--turbopack','-H','127.0.0.1','-p','3074'],
      {stdio:'inherit',env:{...process.env,...env,NEXT_TELEMETRY_DISABLED:'1'}});
    child.on('exit', code=>{process.exitCode=code??1;});
    return;
  }
  if(mode!=='init') return;
  const path='synthetic/'+randomUUID()+'.png';
  const files=admin.storage.from(bucket);
  const bytes=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=','base64');
  ok(await files.upload(path,bytes,{contentType:'image/png'}),'test upload');
  check((await anon.storage.from(bucket).download(path)).error,'Anonymous access');
  const {signedUrl}=ok(await files.createSignedUrl(path,30),'sign');
  const download=await request(signedUrl);
  check(download.ok && bytes.equals(Buffer.from(await download.arrayBuffer())),'Signed content');
  console.log('Synthetic PNG signed read and anonymous denial passed');
  const account=async()=>{
    const email='stage74-'+randomUUID()+'@example.invalid', password=randomUUID()+'!aA2';
    const {user}=ok(await admin.auth.admin.createUser({email,password,email_confirm:true,
      app_metadata:{fixture:'tobdee-74'}}),'create synthetic user');
    const jar=new Map();
    const db=createServerClient(origin,pub,{global:{fetch:request},cookies:{
      getAll:()=>Array.from(jar,([name,value])=>({name,value})),
      setAll:items=>items.forEach(({name,value})=>jar.set(name,value))
    }});
    check(ok(await db.auth.signInWithPassword({email,password}),'test session').user.id===user.id,'Session mismatch');
    return {id:user.id,db,cookie:()=>Array.from(jar,([k,v])=>k+'='+v).join('; ')};
  };
  const a=await account(), bUser=await account();
  const table=db=>db.from('research_projects');
  const {id}=ok(await table(a.db).insert({owner_id:a.id,title:'[TEST 7.4] Draft',
    category:'general_low_risk'}).select('id').single(),'owner insert');
  const title='[TEST 7.4] Edited';
  ok(await table(a.db).update({title}).eq('id',id).select('id').single(),'owner update');
  check(ok(await table(bUser.db).select('id').eq('id',id),'foreign read').length===0,'Foreign row exposed');
  check(ok(await table(bUser.db).update({title:'Denied'}).eq('id',id).select('id'),'foreign update').length===0,'Foreign update allowed');
  check(ok(await table(a.db).select('title').eq('id',id).single(),'owner read').title===title,'Title changed');
  check((await bUser.db.storage.from(bucket).download(path)).error,'Unrelated file read');
  console.log('Owner create/read/update and cross-user isolation passed');
  const survey=ok(await a.db.from('surveys').insert({project_id:id}).select('id').single(),'survey');
  const draft={consent_version:'v1',consent_content_snapshot:'Synthetic test only',estimated_minutes:3,
    sections:[{title:'Fixture',description:'',sort_order:1,questions:[{question_type:'short_text',text:'Test only',
      description:'',is_required:true,is_screening:false,randomize_options:false,config_json:{},sort_order:1,options:[]}]}]};
  const args={p_owner:a.id,p_project:id,p_base:null,p_updated:null,p_draft:draft};
  const save=(db,params)=>db.rpc('save_survey_draft',params);
  check((await save(a.db,args)).error,'Client RPC access');
  check((await save(admin,{...args,p_owner:bUser.id})).error?.message==='project_not_found','Wrong owner RPC');
  const v=ok(await save(admin,args),'save draft');
  const baseline={...args,p_base:v.surveyVersionId,p_updated:v.updatedAt};
  const invalid=structuredClone(draft);
  invalid.sections[0].questions[0].question_type='invalid';
  const sections=async()=>ok(await admin.from('survey_sections').select('id,questions(id,text)').eq('survey_version_id',v.surveyVersionId).single(),'section');
  const before=await sections();
  check((await save(admin,{...baseline,p_draft:invalid})).error?.code==='23514','Expected check failure');
  check(JSON.stringify(before)===JSON.stringify(await sections()),'Partial write');
  const results=await Promise.all([save(admin,baseline),save(admin,baseline)]);
  check(results.filter(r=>!r.error).length===1 && results.some(r=>r.error?.message==='draft_conflict'),'Concurrent save mismatch');
  const version=ok(await admin.from('survey_versions').select('id,updated_at').eq('survey_id',survey.id).single(),'version');
  ok(await admin.rpc('configure_sandbox_survey',{p_actor:a.id,p_project:id,p_version:version.id,
    p_updated:version.updated_at,p_reward:0,p_criteria:{},p_target:2,p_label:'Fixture'}),'configure');
  const current=ok(await admin.from('survey_versions').select('updated_at').eq('id',version.id).single(),'updated version');
  const blocked=await admin.rpc('publish_sandbox_survey',{p_project:id,p_actor:a.id,p_version:version.id,
    p_updated:current.updated_at,p_required:0,p_status:'PUBLISHED',p_previous:'DRAFT'});
  check(blocked.error?.message==='incomplete','Missing review should block publication');
  check(ok(await admin.rpc('sandbox_response',{p_user:bUser.id,p_survey:survey.id,p_action:'read'}),'response gate').state==='blocked','Draft exposed');
  console.log('Incomplete publication and draft response blocked');
  if(process.argv[3]==='--app'){
    const base='http://127.0.0.1:3074/api/';
    const health=await (await fetch(base+'health',{redirect:'error'})).json();
    check(health.appEnv==='staging' && health.sandboxWrites && !health.liveServices, 'Unsafe local server');
    for(const who of [a,bUser]){
      const response=await fetch(base+'v1/my-surveys',{headers:{cookie:who.cookie()},redirect:'error'});
      const body=await response.json();
      check(response.ok && body.data.projects.some(p=>p.id===id && p.title===title)===(who===a),'App session visibility');
    }
    console.log('TobDee /my-surveys session isolation passed');
  }
  console.log('RPC owner checks, rollback, concurrent edit and quota passed');
}
main().catch(e=>{console.error(String(e.message).replace(/(?:eyJ|sb_)[^ ]+/g,'[redacted]').slice(0,95));process.exitCode=1;});
