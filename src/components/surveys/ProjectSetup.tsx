'use client';

import React, {useEffect, useState} from 'react';
import {apiRequest} from '@/lib/api/client';
import {GENDER_OPTIONS, PROVINCE_OPTIONS} from '@/modules/profiles/options';
import {calculateResponseCostSatang} from '@/modules/config/pricing';
import {type Publication, satangFromInput, documentNames} from '@/modules/surveys/publication';

const issues: Record<string,[string,string]> = {
  MISSING_QUESTIONS: ['เพิ่มคำถามอย่างน้อย 1 ข้อ','edit'],
  MISSING_CONSENT: ['เขียนคำชี้แจงและขอความยินยอม','edit'],
  MISSING_QUOTA: ['กำหนดจำนวนผู้ตอบ','target'],
  MISSING_AI_ETHICS_SCREENING: ['ตรวจความเสี่ยงเบื้องต้น (Mock)','ethics'],
  CATEGORY_BLOCKED_IN_MVP: ['ยังไม่เปิดรับโครงการประเภทนี้','ethics'],
  ETHICS_REVIEW_MISSING_OR_NOT_APPROVED: ['ต้องได้รับอนุมัติจริยธรรมจากผู้ตรวจ','ethics'],
  ETHICS_APPROVAL_EXPIRED: ['ผลอนุมัติหมดอายุ ต้องตรวจใหม่','ethics'],
  DOCUMENTS: ['ตรวจเอกสารที่ขาดหรือรอยืนยัน','ethics'],
  ADMIN_REVIEW_REQUIRED: ['ต้องได้รับอนุมัติจากผู้ดูแล','approval'],
  INSUFFICIENT_PROJECT_FUNDING: ['งบทดลองยังไม่พอ','budget'],
  UNSUPPORTED: ['ตรวจเงื่อนไขเดิมที่ยังไม่รองรับ','target'],
  IN_REVIEW: ['รอผู้ตรวจดำเนินการ','approval'],
  LOCKED: ['สถานะนี้ยังเผยแพร่ซ้ำไม่ได้','target'],
};
const docStatus: Record<string,string> = {MISSING:'ยังไม่ได้แนบ',UPLOADED:'รอตรวจ',VERIFIED:'ตรวจแล้ว',
  NEEDS_REVISION:'ต้องแก้ไข',EXPIRED:'หมดอายุ',REJECTED:'ไม่ผ่าน'};
const money = (n:number) => (n/100).toLocaleString('th-TH',{minimumFractionDigits:2,maximumFractionDigits:2})+' บาท';

export function ProjectSetup({projectId}:{projectId:string}) {
  const base = '/api/v1/my-surveys/'+projectId+'/';
  const [data,setData] = useState<Publication>();
  const [error,setError] = useState('');
  const [message,setMessage] = useState('');
  const [busy,setBusy] = useState(false);
  const [reload,setReload] = useState(0);
  useEffect(()=>{
    let current=true;
    apiRequest<Publication>(base+'publish').then(result=>{
      if(!current) return;
      if(result.ok) setData(result.data);
      else setError('โหลดข้อมูลไม่ได้ ตรวจสิทธิ์เจ้าของและการเชื่อมต่อ แล้วลองอีกครั้ง');
      setBusy(false);
    });
    return ()=>{current=false;};
  },[base,reload]);
  function refresh() {
    setBusy(true);
    setError('');
    setReload(n=>n+1);
  }
  async function run(task:()=>Promise<boolean>, success:string) {
    if(busy || !data?.sandbox || data.locked) return;
    setBusy(true);
    setMessage('');
    setError('');
    try {
      if(await task()){
        setMessage(success);
        refresh();
        return;
      }
    } catch { /* Do not expose storage or server internals */ }
    setError('ทำรายการไม่สำเร็จ ตรวจสถานะล่าสุดก่อนลองใหม่ ร่างอาจเปลี่ยนหรือ Sandbox ยังไม่พร้อม');
    setBusy(false);
  }
  return <div className="space-y-5">
    <div className="td-row">
      <strong>ตั้งค่าและเผยแพร่ · Sandbox</strong>
      <button className="td-link" disabled={busy} onClick={refresh}>ตรวจสถานะล่าสุด</button>
    </div>
    <p>ใช้ข้อมูลทดสอบเท่านั้น ไม่มีการเรียกเก็บหรือจ่ายเงินจริง</p>
    <div role="status" className="td-muted">{busy || (!data&&!error) ? 'กำลังตรวจสอบ…' : message}</div>
    {error && <p role="alert">{error}</p>}
    {data && <Settings key={data.updatedAt+':'+data.projectStatus+':'+data.available+':'+data.screened+':'+JSON.stringify(data.documents)}
      d={data} base={base} editor={'/my-surveys/'+projectId+'/edit'} busy={busy} run={run}/>}
  </div>;
}

function Settings({d,base,editor,busy,run}:{d:Publication;base:string;editor:string;busy:boolean;
  run:(task:()=>Promise<boolean>,success:string)=>void}) {
  const [province,setProvince]=useState(d.criteria.province ?? '');
  const [gender,setGender]=useState(d.criteria.gender ?? '');
  const [target,setTarget]=useState(String(d.target||''));
  const [reward,setReward]=useState((d.reward/100).toFixed(2));
  const [confirm,setConfirm]=useState(false);
  const count = Number(target);
  const satang = satangFromInput(reward);
  const cost = satang!==null && /^\d+$/.test(target) && count>=1 && count<=100000
    ? calculateResponseCostSatang(satang,d.bps) : null;
  const dirty = count!==d.target || satang!==d.reward || province!==(d.criteria.province??'') || gender!==(d.criteria.gender??'');
  const disabled=busy || d.locked || !d.sandbox || !d.supported;
  const blocked=disabled || dirty;
  const shortfall=Math.max(0,d.required-d.available);
  const amount=Math.min(shortfall,100000000);
  const published=d.versionPublished;
  const snapshot={versionId:d.versionId,updatedAt:d.updatedAt,required:d.required};
  const post=async (path:string,body:unknown,headers?:Record<string,string>)=>
    (await apiRequest(base+path,{method:'POST',body:JSON.stringify(body),headers})).ok;
  function save(){
    run(async()=> (await apiRequest(base+'targeting',{method:'PUT',body:JSON.stringify({
      versionId:d.versionId,updatedAt:d.updatedAt,rewardSatang:satang,
      criteria_json:{gender:gender||undefined,province:province||undefined},
      quotas:[{label:d.quotaLabel,target_count:count,criteria_json:{}}],
    })})).ok,'บันทึกกลุ่มเป้าหมายและงบทดลองแล้ว');
  }
  async function upload(file:File,type:string){
    const extension=({'image/jpeg':'jpg','image/png':'png','application/pdf':'pdf'} as Record<string,string>)[file.type];
    if(!extension || !file.size || file.size>10485760) return false;
    const result=await apiRequest<{uploadUrl:string;path:string;isMock:boolean}>(base+'ethics-docs/upload-url',{
      method:'POST',body:JSON.stringify({mimeType:file.type,sizeBytes:file.size,extension})});
    if(!result.ok || result.data.isMock) return false;
    const url=new URL(result.data.uploadUrl);
    const endpoint = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if(!endpoint || url.origin !== new URL(endpoint).origin ||
       !url.pathname.startsWith('/storage/v1/object/upload/sign/ethics-docs/')) return false;
    const form=new FormData();
    form.append('cacheControl','3600');
    form.append('',file);
    if(!(await fetch(url,{method:'PUT',body:form,credentials:'omit',redirect:'error'})).ok) return false;
    return post('ethics-docs',{doc_type:type,approved_version_id:d.versionId,storage_path:result.data.path,
      mime_type:file.type,size_bytes:file.size});
  }
  const readyForCheck = !blocked && d.target>0 && d.questionCount>0 && !d.blockers.includes('MISSING_CONSENT');
  return <>
    {!d.sandbox && <p className="td-panel">โหมดอ่านอย่างเดียว ลองคำนวณงบได้ การบันทึกตั้งค่าและเผยแพร่เปิดเฉพาะ Sandbox ที่ตั้งค่าแล้ว</p>}
    <nav className="td-row" aria-label="ตั้งค่าโครงการ">
      <a className="td-link" href="#target">กลุ่มเป้าหมาย</a>
      <a className="td-link" href="#budget">งบประมาณ</a>
      <a className="td-link" href="#ethics">จริยธรรม</a>
      <a className="td-link" href="#summary">ตรวจความพร้อม</a>
    </nav>
    <section className="td-panel space-y-4" id="target">
      <h2>1. ใครตอบได้บ้าง</h2>
      <p>หนึ่งคนตอบได้ครั้งเดียว ต้องผ่านเงื่อนไขอายุและการยืนยันตัวตนจำลอง หากกรองข้อมูล คนที่ไม่ได้ระบุข้อมูลนั้นจะไม่เข้าเกณฑ์</p>
      {!d.supported ? <p>มีหลายโควตาหรือเงื่อนไขพิเศษ ระบบจะเก็บค่าเดิมไว้</p> :
      <fieldset className="grid gap-4 sm:grid-cols-2" disabled={busy||d.locked||d.settingsFrozen}>
        <label className="td-field">จังหวัดปัจจุบัน<select value={province} onChange={e=>setProvince(e.target.value)}>
          <option value="">ทุกจังหวัด</option>{PROVINCE_OPTIONS.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}
        </select></label>
        <label className="td-field">เพศ<select value={gender} onChange={e=>setGender(e.target.value)}>
          <option value="">ทุกเพศ</option>{GENDER_OPTIONS.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}
        </select></label>
        <label className="td-field">จำนวนผู้ตอบ (1–100,000 คน)<input inputMode="numeric" value={target} onChange={e=>setTarget(e.target.value)}/></label>
        <label className="td-field">รางวัลจำลองต่อคน (0–5,000 บาท)<input inputMode="decimal" value={reward} onChange={e=>setReward(e.target.value)}/></label>
      </fieldset>}
      {d.settingsFrozen && !d.locked && <p>ตั้งค่ารุ่นนี้คงที่หลังเริ่มตรวจ หากต้องการเปลี่ยน ให้ <a className="td-link" href={editor}>แก้และบันทึกร่างรุ่นใหม่</a> แล้วตั้งโควตาและตรวจใหม่</p>}
      <div id="budget" className="td-feature" aria-live="polite">
        <h3>งบประมาณ Sandbox {dirty && '· ยังไม่ได้บันทึก'}</h3>
        {cost ? <>
          <p>รางวัล {money(cost.respondentRewardSatang)} + ค่าบริการ {d.bps/100}% ({money(cost.platformFeeSatang)}) ต่อคน</p>
          <strong>{count.toLocaleString()} คน × {money(cost.totalPerResponseSatang)} = {money(cost.totalPerResponseSatang*count)}</strong>
        </> : <p>กรอกจำนวนเต็มตามช่วงที่กำหนด และรางวัลทศนิยมไม่เกิน 2 ตำแหน่ง</p>}
        <p>ยอดพร้อมใช้ {money(d.available)} · กันไว้แล้ว {money(d.reserved)}</p>
      </div>
      {!d.locked && !d.settingsFrozen && <button className="td-primary" disabled={disabled||!dirty||!cost} onClick={save}>บันทึกการตั้งค่า</button>}
      {!dirty && !d.locked && shortfall>0 && <div className="td-row">
        <span>ยังขาด {money(shortfall)}</span>
        <button className="td-outline" disabled={blocked} onClick={()=>run(()=>post('topup',{amount_satang:amount},
          {'Idempotency-Key':[d.versionId,d.available,d.required].join('-')}),'เติมงบทดลองแล้ว')}>เติมงบจำลอง {money(amount)}</button>
      </div>}
    </section>
    <section className="td-panel space-y-4" id="ethics">
      <h2>2. จริยธรรมและการตรวจสอบ</h2>
      <p>บันทึกคำถาม ความยินยอม และโควตาก่อนเริ่มตรวจหรือแนบไฟล์ หลังจากนั้นการแก้ไขจะต้องสร้างร่างรุ่นใหม่</p>
      <p>การคัดกรอง AI (Mock) เป็นเพียงคำแนะนำ ผู้ตรวจเป็นผู้พิจารณาอนุมัติ</p>
      {d.screened ? <strong>คัดกรองจำลองแล้ว</strong> :
        <button className="td-outline" disabled={!readyForCheck} onClick={()=>run(()=>post('ai-review',
          {versionId:d.versionId,reviewType:'ethics'}),'คัดกรองจำลองแล้ว')}>ตรวจความเสี่ยง (Mock)</button>}
      <p>{d.ethicsRequired?'ต้องผ่านการพิจารณาจริยธรรมสำหรับรุ่นนี้':'นโยบายนี้ไม่บังคับการอนุมัติ EC/IRB'}</p>
      {d.documents.length>0 && <p>{d.storageReady?'ใช้ไฟล์ทดสอบ PDF, PNG หรือ JPEG ไม่เกิน 10 MB เท่านั้น':'ยังไม่พร้อมรับไฟล์ ต้องมีพื้นที่ส่วนตัวใน Sandbox'}</p>}
      {d.documents.map(doc=><div className="space-y-2" key={doc.type}>
        <strong>{documentNames[doc.type]??doc.type} · {docStatus[doc.status]??doc.status}</strong>
        {d.storageReady && !['VERIFIED','UPLOADED'].includes(doc.status) &&
          <label className="td-field">แนบไฟล์ทดสอบ {documentNames[doc.type]??doc.type}
            <input className="w-full min-w-0" type="file" disabled={!readyForCheck}
              accept="application/pdf,image/jpeg,image/png" onChange={e=>{
                const file=e.target.files?.[0];
                if(file) run(()=>upload(file,doc.type),'แนบเอกสารแล้ว รอผู้ตรวจ');
                e.target.value='';
              }}/>
          </label>}
      </div>)}
      <div id="approval">
        <p>สถานะโครงการ · {d.projectStatus}</p>
        {d.projectStatus==='ADMIN_REVIEW' && <p>รอผู้ดูแลตรวจโครงการ</p>}
        {d.projectStatus==='DOCUMENT_REVIEW' && <p>รอผู้ตรวจเอกสาร ระบบทดลองยังไม่รองรับการอนุมัติเอกสารครบวงจร</p>}
        {d.canSubmit && <button className="td-outline" disabled={blocked} onClick={()=>run(()=>post('publish',
          {...snapshot,action:'review'}),'ส่งตรวจใน Sandbox แล้ว')}>ส่งให้ผู้ตรวจพิจารณา</button>}
      </div>
    </section>
    <section className="td-panel space-y-4" id="summary">
      <h2>3. {published?'โครงการเผยแพร่แล้ว':'ตรวจความพร้อมก่อนเผยแพร่'}</h2>
      <p>รุ่น {d.versionNumber} · {d.questionCount} ข้อ · ประมาณ {d.minutes} นาที</p>
      <p>ตอบครบแล้ว {d.completed} จาก {d.target} คน</p>
      {d.supported && <p>{PROVINCE_OPTIONS.find(o=>o.value===d.criteria.province)?.label??'ทุกจังหวัด'} · {GENDER_OPTIONS.find(o=>o.value===d.criteria.gender)?.label??'ทุกเพศ'}</p>}
      <p>ข้อมูลที่บันทึก · {d.target} คน · รางวัล {money(d.reward)} และค่าบริการ {money(d.fee)} ต่อคน</p>
      <strong>งบรวม {money(d.required)} (Sandbox)</strong>
      {dirty && <p>ค่าที่ลองเปลี่ยนยังไม่รวมในสรุปนี้</p>}
      {!published && <>
        {d.blockers.length ? <div><h3>ยังเผยแพร่ไม่ได้</h3>
          <ul>{d.blockers.map(code=>{
            const [text,link]=issues[code]??[code,'approval'];
            return <li key={code}><a className="td-link" href={link==='edit'?editor:'#'+link}>{text} →</a></li>;
          })}</ul></div> : <p>ผ่านเงื่อนไขที่ตรวจแล้ว</p>}
        <p>เมื่อเผยแพร่ ระบบจะกันงบจำลองและล็อกรุ่นนี้ ไม่มีการจ่ายเงินจริง</p>
        <label className="td-row"><input type="checkbox" disabled={blocked||!!d.blockers.length}
          checked={confirm} onChange={e=>setConfirm(e.target.checked)}/>ตรวจเงื่อนไขและงบจำลองแล้ว</label>
        <button className="td-primary" disabled={blocked||!!d.blockers.length||!confirm} onClick={()=>run(
          ()=>post('publish',{...snapshot,action:'publish'}),'เผยแพร่ใน Sandbox แล้ว')}>เผยแพร่ใน Sandbox</button>
      </>}
    </section>
  </>;
}
