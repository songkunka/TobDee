import http from 'node:http';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import next from 'next';

const base='http://127.0.0.1:3116';
assert.equal(process.env.NEXT_PUBLIC_SUPABASE_URL,'http://127.0.0.1:5416');
assert.equal(process.env.SUPABASE_SERVICE_ROLE_KEY,'tester-only');
const uid='10000000-0000-4000-8000-000000000001';
const user={id:uid,email:'fixture@example.invalid',user_metadata:{},app_metadata:{},aud:'authenticated',role:'authenticated'};
const session={user,access_token:'local-only',refresh_token:'local-refresh',expires_at:Math.floor(Date.now()/1000)+3000,token_type:'bearer'};
let log=[],fail='',fresh=false;
const mock=http.createServer((req,res)=>{
  const url=new URL(req.url,base), key=url.pathname.split('/').pop();
  const t=Date.now();
  const projects=Array.from({length:Math.min(Number(url.searchParams.get('limit')||24),24)},(_,i)=>({
    id:'project'+i,owner_id:'other',title:'แบบทดสอบ '+i,category:'general_low_risk',description:'Fixture',
    surveys:{id:'survey'+i,start_at:'2026-01-01T00:00:00Z',end_at:'2030-01-01T00:00:00Z',
      survey_versions:[{id:'version'+i,version_number:1,status:'PUBLISHED',estimated_minutes:4,
      consent_version:'1',consent_content_snapshot:'Test '.repeat(80),reward_satang_snapshot:0}]}
  }));
  const data={user,users:[{display_name:'Fixture'}],user_roles:[],respondent_profiles:[{birth_year:1991,age_confirmed_18_plus:true,display_alias:'Tester',pseudonym_id:'pseudo'}],
    research_projects:projects,ledger_accounts:[{id:'account'}],ledger_entries:[{direction:'CREDIT',amount_satang:fresh?6789:1234}],
    identity_verifications:[{status:fresh?'failed':'pending'}],withdrawal_requests:[],survey_responses:[]};
  log.push([key,t]);
  setTimeout(()=>{
    res.setHeader('Content-Type','application/json');
    res.setHeader('Cache-Control','no-store');
    res.setHeader('Content-Range','*/0');
    if(key===fail||!(key in data)){res.statusCode=400;res.end('{"message":"fixture"}');return;}
    res.end(JSON.stringify(data[key]));
  },80);
});
const listen=(s,p)=>new Promise(resolve=>s.listen(p,'127.0.0.1',resolve));
await listen(mock,5416);
const app=next({dev:false,hostname:'127.0.0.1',port:3116});
await app.prepare();
await listen(http.createServer(app.getRequestHandler()),3116);
const browser=await chromium.launch({channel:'chrome',headless:true});
const label=process.argv[2];
assert(label && /^[a-z][a-z0-9-]*$/.test(label) && label !== 'before', 'Use a new result label');
const samples=[];
try{
for(const mobile of [false,true])for(let run=0;run<3;run++){
  fresh=false;
  const ctx=await browser.newContext({viewport:mobile?{width:390,height:844}:{width:1440,height:900},isMobile:mobile,hasTouch:mobile});
  await ctx.addCookies([{name:'sb-127-auth-token',value:'base64-'+Buffer.from(JSON.stringify(session)).toString('base64url'),url:base}]);
  const p=await ctx.newPage();
  const errors=[];
  const routes=[];
  p.on('request',r=>{
    const url=new URL(r.url());
    if(url.searchParams.has('_rsc')) routes.push([url.pathname,r.headers()['next-router-prefetch']==='1']);
  });
  p.on('pageerror',e=>errors.push(e.message.slice(0,80)));
  p.setDefaultTimeout(8000);
  await p.addInitScript(()=>{
    window.tasks=[];
    new PerformanceObserver(l=>window.tasks.push(...l.getEntries().map(x=>[x.startTime,x.duration]))).observe({type:'longtask',buffered:true});
    document.addEventListener('click',e=>{
      if(e.target.closest('.td-nav a'))window.begin=performance.now();
    },true);
  });
  await p.goto(base+'/dashboard',{waitUntil:'networkidle',timeout:30000});
  if(!await p.locator('#workspace h1').count())throw Error('Start '+p.url()+' '+(await p.locator('body').innerText()).slice(0,80));
  const initial=await p.evaluate(()=>{const resources=performance.getEntriesByType('resource');return {
    js:resources.filter(r=>r.name.includes('.js')).reduce((a,r)=>a+r.transferSize,0),
    img:resources.filter(r=>r.initiatorType==='img').reduce((a,r)=>a+r.transferSize,0),
    long:window.tasks.map(x=>x[1]),load:performance.getEntriesByType('navigation')[0].loadEventEnd
  }});
  async function go(path,error=false){
    const link=p.locator('.td-nav a[href^="/'+path+'"]:visible').first();
    if(!await link.count())await p.locator('.td-nav summary:visible').click();
    log=[];routes.length=0;
    await p.evaluate(()=>{
      window.begin=0; window.busy=false;window.changes=0;
      window.monitor=new MutationObserver(()=>{if(window.begin){
        window.changes++;
        if(document.querySelector('#workspace [aria-busy=true]'))window.busy=true;
      }});
      window.monitor.observe(document.querySelector('#workspace'),{childList:true,subtree:true});
    });
    await link.click();
    await p.waitForFunction(({path,error})=>location.pathname==='/'+path && window.begin &&
      !document.querySelector('#workspace [aria-busy=true]') &&
      document.querySelector(error?'#workspace [role=alert]':path==='surveys'?'#workspace input[type=search]':'#workspace h1')?.getClientRects().length,{path,error});
    const m=await p.evaluate(async()=>{
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const start=window.begin,ms=Math.round(performance.now()-start);
      window.monitor.disconnect();
      const resources=performance.getEntriesByType('resource').filter(r=>r.startTime>=start);
      return {ms,busy:window.busy,changes:window.changes,long:window.tasks.filter(t=>t[0]>=start).map(t=>t[1]),
        js:resources.filter(r=>r.name.includes('.js')).reduce((a,r)=>a+r.transferSize,0),
        rsc:resources.filter(r=>r.name.includes('_rsc')).length,
        overflow:document.documentElement.scrollWidth>innerWidth+1};
    });
    const requests=log.map(([k,t])=>[k,t-log[0][1]]);
    return {...m,requests,routes:[...routes]};
  }
  for(const phase of ['cold','warm']){
    fresh=phase==='warm';
    for(const path of ['surveys','profile','kyc','wallet','history','dashboard']){
      const metrics=await go(path);
      const body=await p.locator('#workspace').innerText();
      if(path==='wallet')assert(body.includes(fresh?'67.89':'12.34'));
      if(path==='kyc')assert(body.includes(fresh?'ไม่สำเร็จ':'รอผล'));
      if(path==='surveys'){
        const input=p.locator('#workspace input[type=search]');
        await input.fill('แบบทดสอบ 23');
        await p.waitForFunction(()=>document.querySelectorAll('#workspace details').length===1);
        await input.fill('');
        await p.locator('#workspace summary').first().click();
        await p.locator('#workspace details[open] button').first().waitFor();
      }
      samples.push({mobile,run,phase,path,...metrics,...(path==='surveys'&&phase==='cold'?{initial}:{})});
    }
  }
  console.log(mobile,run,samples.slice(-12).map(s=>s.ms).join(','),errors);
  if(run===0){
    fail='research_projects';await go('surveys',true);fail='';
    fail='identity_verifications';await go('kyc',true);fail='';
    if(label==='after'){
      fail='ledger_entries';await go('wallet',true);fail='';
      fail='respondent_profiles';await go('profile',true);fail='';
      await go('wallet');
      await go('profile');
      await go('kyc');
      await p.route('**/api/v1/identity/sessions',r=>r.fulfill({status:503,json:{ok:false,error:{code:'ERR_TEST'}}}));
      await p.locator('#workspace button').first().click();
      await p.getByText('ลองเริ่มใหม่ (Mock)').waitFor();
      await p.goBack();
      await p.waitForURL('**/profile*');
      await p.reload();
      await p.locator('#workspace h1').waitFor();
      await go('surveys');
      const row=p.locator('#workspace details').first();
      const summary=row.locator('summary');
      await summary.focus();
      await p.keyboard.press('Enter');
      const action=row.locator('button').first();
      await action.waitFor();
      await summary.click();
      await summary.click();
      await action.waitFor();
      await go('wallet');
      await p.reload();
      await p.getByText('67.89 ฿',{exact:true}).waitFor();
    }
    await ctx.clearCookies();
    await p.goto(base+'/wallet');
    await p.waitForURL('**/login?**');
  }
  assert.equal(errors.length,0);
  await ctx.close();
  writeFileSync('docs/development/'+label+'-16.json',JSON.stringify(samples,null,1)+'\n');
}
}finally{await browser.close();}
process.exit(0);
