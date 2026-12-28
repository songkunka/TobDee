// Standalone editor test. Render actual components with intercepted API responses.
// node tests/browser/survey-editor.mjs (requires the existing local Chrome installation)
import { build } from 'esbuild';
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';

const bundle = await build({
  stdin: { resolveDir: process.cwd(), loader: 'tsx', contents: `
    import './src/components/brand/palette.css';
    import {createRoot} from 'react-dom/client';
    import {ManageSurveyProjectClient} from './src/components/surveys/ManageSurveyProjectClient';
    import {CreateSurveyBuilder, SurveyEditor} from './src/components/surveys/SurveyEditor';
    import {ProjectSetup} from './src/components/surveys/ProjectSetup';
    import {ResponseForm} from './src/app/(app)/surveys/ResponseForm';
    import './src/components/profile-ui/workspace.css';
    import './src/components/profile-ui/respondent.css';
    import './src/components/ui/state-blocks.css';
    const sampleProject = {
      id: 'project',
      title: 'Test',
      description: '',
      objective: 'Example objective',
      category: 'general_low_risk',
      researcher_type: 'individual',
      institution_name: null,
      advisor_name: null,
      status: 'DRAFT',
      risk_level: 'unassessed',
      requires_ethics_approval: false,
    };
    createRoot(document.querySelector('main')).render(
      location.pathname === '/respond' ? <ResponseForm survey="project" version="v1" /> :
      location.pathname.endsWith('/create') ? <CreateSurveyBuilder accountId="owner" /> :
      location.pathname.endsWith('/edit') ? <SurveyEditor accountId="owner" projectId="project"/> :
      location.pathname.endsWith('/settings') ? (
        <div className="cp-view">
          <ProjectSetup projectId="project" initialProject={sampleProject} />
        </div>
      ) :
      <ManageSurveyProjectClient projectId="project" initialProject={sampleProject} initialAnalytics={null} />
    );
  ` },
  plugins: [{ name: 'local', setup(b) {
    b.onResolve({filter: /^next[/](link|navigation)$/}, args => ({path: args.path, namespace: 'test'}));
    b.onLoad({filter: /.*/, namespace: 'test'}, () => ({
      contents: "export default 'a'; export const useRouter=()=>({push:href=>location.assign(href),refresh:()=>{}})",
    }));
  }}],
  bundle: true, jsx: 'automatic', write: false, outdir: 'out', external: ['/brand/*'],
  define: { 'process.env.NODE_ENV': '"production"' },
});
const css = bundle.outputFiles.find(f => f.path.endsWith('.css')).text;
const js = bundle.outputFiles.find(f => f.path.endsWith('.js')).text;
const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const width of [1280, 375, 320]) {
    const page = await browser.newPage({ viewport: { width, height: 812 } });
    page.setDefaultTimeout(4500);
    const errors = [];
    page.on('dialog', d => { errors.push(d.type()); return d.dismiss(); });
    page.on('pageerror', e => errors.push(e.message));
    const initial = {
      title: 'ทดสอบ', version: null,
      draft: { consent_version:'1.0', consent_content_snapshot:'', estimated_minutes:5,
        sections:[{title:'คำถาม',description:'',sort_order:0,questions:[]}] },
    };
    let record = initial;
    let writes = 0;
    let failure = '';
    let denied = false;
    const url = 'http://localhost/my-surveys/project/edit';
    const settingsUrl = 'http://localhost/my-surveys/project/settings';
    const api = 'http://localhost/api/v1/my-surveys/project/survey';
    const projectApi = 'http://localhost/api/v1/my-surveys/project';
    const state={versionId:'v1',versionNumber:1,updatedAt:'rev1',supported:true,projectStatus:'DRAFT',
      sandbox:true,questionCount:4,minutes:5,reward:2000,fee:700,bps:3500,target:0,criteria:{},quotaLabel:'Group',
      completed:0,available:0,reserved:0,required:0,documents:[],screened:false,serviceFeeChargingEnabled:true};
    let approved=false;
    const actions = [];
    await page.route('**/*', async route => {
      const req = route.request();
      if (req.url() === 'http://localhost/brand/deedee/04-news.webp' && req.resourceType() === 'image') {
        return route.fulfill({path: 'public/brand/deedee/04-news.webp', contentType: 'image/webp'});
      }
      if (req.url() === 'http://localhost/api/v1/surveys/project/start') {
        const {action} = req.postDataJSON();
        actions.push(action);
        const data = action === 'read' ? {state:'draft',revision:1,answers:{},expires:Date.now()+60000,
          snapshot:{version:'v1',questions:[],consent:'Test',consentVersion:'1'}} : {state:'withdrawn'};
        return route.fulfill({json:{ok:true,data,meta:{isMock:true}}});
      }
      if (req.url() === 'http://localhost/api/v1/my-surveys' && req.method()==='POST') {
        assert.equal(req.postDataJSON().title, 'Project');
        return route.fulfill({json:{ok:true,data:{project:{id:'project'}}}});
      }
      if (req.url() === projectApi && req.method() === 'PATCH') {
        const body = req.postDataJSON();
        return route.fulfill({json:{ok:true,data:{project:{id:'project',...body}}}});
      }
      if ([
        url,
        settingsUrl,
        'http://localhost/respond',
        'http://localhost/my-surveys/project',
        'http://localhost/my-surveys/create',
      ].includes(req.url())) return route.fulfill({contentType: 'text/html', body:
        '<!DOCTYPE html><meta charset=utf-8><meta name="viewport" content="width=device-width"><style>' +
        '*{box-sizing:border-box}body,p,h1,h2,h3,fieldset{margin:0}fieldset{padding:0;border:0;min-width:0}body{padding:12px}button{font:inherit}.min-w-0{min-width:0}.sr-only{position:absolute;clip-path:inset(50%);width:1px;height:1px;overflow:hidden}' +
        css + '</style><main class="td-work td-respondent"></main><script>' + js + '</script>'});
      const path=req.url().split('/').pop();
      if(['targeting','publish','topup','ai-review'].includes(path)){
        if(req.method()!=='GET'){
          const input=req.postDataJSON();
          if(path==='targeting'){
            assert.equal(input.quotas[0].target_count,3);
            assert.equal(input.rewardSatang,1000);
            assert.deepEqual(input.criteria_json.genders ?? input.criteria_json.gender,['female']);
            Object.assign(state,{target:3,reward:1000,fee:350,required:4050,criteria:input.criteria_json,updatedAt:'rev2'});
          }else if(path==='ai-review'){
            assert.equal(input.reviewType,'ethics');
            state.screened=true;
          }else if(path==='topup'){
            assert.equal(input.amount_satang,4050);
            assert.ok(req.headers()['idempotency-key']);
            state.available=4050;
          }else if(input.action==='review'){
            state.projectStatus='ADMIN_REVIEW';
          }else{
            assert.ok(approved && state.screened && state.available===4050);
            assert.equal(input.updatedAt,'rev2');
            Object.assign(state,{projectStatus:'PUBLISHED',versionPublished:true,locked:true,available:0,reserved:4050});
          }
        }
        const blockers=[!state.target&&'MISSING_QUOTA',!state.screened&&'MISSING_AI_ETHICS_SCREENING',
          !approved&&'ADMIN_REVIEW_REQUIRED',state.available<state.required&&'INSUFFICIENT_PROJECT_FUNDING'].filter(Boolean);
        return route.fulfill({json:{ok:true,data:{...state,blockers,canSubmit:state.screened&&state.projectStatus==='DRAFT'}}});
      }
      if (req.url() !== api) { errors.push('Unexpected network request: ' + req.url()); return route.abort(); }
      if (denied) return route.fulfill({status:404,json:{ok:false,error:{code:'ERR_NOT_FOUND'}}});
      if (req.method() === 'GET') return route.fulfill({json:{ok:true,data:record}});
      assert.equal(req.method(),'PUT');
      writes++;
      if (failure) return route.fulfill({status:503,json:{ok:false,error:{code:failure}}});
      const {base, ...draft} = req.postDataJSON();
      assert.equal(base?.id,record.version?.id);
      assert.equal(base?.updated_at,record.version?.updated_at);
      const version = {id:'91d0a9c8-ca26-4a40-a9d5-ff909e11900f',version_number:1,
        updated_at:new Date().toISOString(),is_locked:false,status:'DRAFT'};
      record = {title:initial.title,version,draft};
      return route.fulfill({json:{ok:true,data:{surveyVersionId:version.id,updatedAt:version.updated_at,versionNumber:1,createdNewVersion:!base}}});
    });
    const button = name => page.getByRole('button', {name, exact:true});
    const field = name => page.getByLabel(name,{exact:true});
    const text = i => page.getByRole('textbox',{name:'คำถามที่ '+i,exact:true});
    async function add(i, label, type) {
      await button('＋ เพิ่มคำถาม').click();
      await expect(text(i)).toBeFocused();
      await text(i).fill(label);
      await field('ประเภทคำถามที่ '+i).selectOption(type);
    }
    async function fits() {
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    }

    // 1. Google Forms direct creation flow (no upfront category/role wall)
    await page.goto('http://localhost/my-surveys/create');
    await field('ชื่อแบบสอบถาม').fill('Project');
    await text(1).fill('Starter question');
    await button('บันทึกร่าง').click();
    await expect(page).toHaveURL(url);
    // Reset record to empty edit state to exercise full edit builder interactions
    record = initial;
    writes = 0;
    await page.goto(url);
    await page.getByRole('link',{name:/กลับไปที่แบบสอบถาม/}).click();
    await page.getByRole('link',{name:/เริ่มออกแบบคำถาม|แก้ไขคำถาม/}).click();
    await expect(page).toHaveURL(url);
    await page.getByText(/เวลาและความยินยอม/).click();
    await page.locator('details textarea').first().fill('Test consent');
    await add(1,'First','short_text');
    await add(2,'Choose','single_choice');
    const option = (n,i) => page.getByRole('textbox', { name: 'ตัวเลือกที่ '+n+' ของคำถามที่ '+i, exact: true });
    await option(1,2).fill('A');
    await option(2,2).fill('B');
    await button('+ เพิ่มตัวเลือก').click();
    await option(3,2).fill('C');
    await button('เลื่อนตัวเลือกที่ 3 ของคำถามที่ 2ขึ้น').press('Enter');
    await button('ลบตัวเลือกที่ 3 ของคำถามที่ 2').click();
    await expect(option(2,2)).toHaveValue('C');
    await page.getByRole('checkbox',{name:'บังคับตอบ'}).nth(1).check();
    await button('เลื่อนคำถามที่ 2ขึ้น').press('Enter');
    await expect(text(1)).toHaveValue('Choose');
    await add(3,'More','multiple_choice');
    await option(1,3).fill('Red');
    await option(2,3).fill('Blue');
    await add(4,'Comments','long_text');
    await add(5,'Delete me','short_text');
    const dialog = page.getByRole('dialog');
    await page.getByRole('link',{name:/กลับไปที่แบบสอบถาม/}).click();
    await expect(dialog).toContainText('ทิ้งการแก้ไข');
    await button('ปิด').click();
    await field('ประเภทคำถามที่ 1').selectOption('short_text');
    await button('ยกเลิก').click();
    await expect(option(2,1)).toHaveValue('C');
    await field('ประเภทคำถามที่ 5').selectOption('single_choice');
    await option(1,5).fill('Temporary');
    await field('ประเภทคำถามที่ 5').selectOption('short_text');
    await button('เปลี่ยนประเภท').click();
    await expect(option(1,5)).toHaveCount(0);
    await button('ลบคำถามที่ 5').click();
    await expect(dialog).toContainText('Delete me');
    await expect(button('ยกเลิก')).toBeFocused();
    const danger = await button('ลบคำถาม').boundingBox();
    const cancel = await button('ยกเลิก').boundingBox();
    assert.ok(
      danger.x + danger.width <= cancel.x ||
      danger.y >= cancel.y + cancel.height ||
      cancel.y >= danger.y + danger.height,
    );
    await page.keyboard.press('Enter');
    await expect(text(5)).toHaveValue('Delete me');
    await button('ลบคำถามที่ 5').click();
    await page.keyboard.press('Escape');
    await expect(text(5)).toHaveValue('Delete me');
    await button('ลบคำถามที่ 5').click();
    await button('ลบคำถาม').click();
    await expect(text(5)).toHaveCount(0);
    await fits();
    await button('พรีวิวมุมผู้ตอบ').click();
    await button('ตรวจคำตอบตัวอย่าง').click();
    await expect(page.getByText('กรุณาตรวจคำตอบข้อนี้')).toBeVisible();
    await field('A').check();
    await field('Red').check();
    await field('Blue').check();
    await field('Comments').fill('preview only');
    await expect(page.getByText(/ตอบครบแล้ว/)).toBeVisible();
    await fits();
    assert.equal(writes,0);
    await button('กลับไปแก้ไข').click();
    await button('บันทึกร่าง').click();
    await expect(page.getByText('บันทึกร่างแล้ว')).toBeVisible();
    const saved = record.draft.sections[0].questions;
    assert.deepEqual(saved.map(q=>q.text),['Choose','First','More','Comments']);
    assert.deepEqual(saved.map(q=>q.sort_order),[0,1,2,3]);
    assert.deepEqual(saved[0].options.map(o=>o.label),['A','C']);
    assert.equal(saved[0].is_required,true);
    assert.ok(!JSON.stringify(record).includes('preview only'));

    await page.reload();
    await expect(text(4)).toHaveValue('Comments');
    await text(4).fill('Edited');
    failure = 'ERR_BACKEND_NOT_CONFIGURED';
    await button('บันทึกร่าง').click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(text(4)).toHaveValue('Edited');
    assert.equal(record.draft.sections[0].questions[3].text,'Comments');
    await button('เก็บสำเนาในแท็บนี้').click();
    await page.reload();
    await button('เปิดสำเนาในแท็บ').click();
    await expect(text(4)).toHaveValue('Edited');
    failure = '';
    await button('บันทึกร่าง').click();
    await expect(page.getByText('บันทึกร่างแล้ว')).toBeVisible();
    await page.reload();
    await expect(text(4)).toHaveValue('Edited');
    await text(4).fill('Unsaved');
    await page.getByRole('link',{name:/กลับไปที่แบบสอบถาม/}).click();
    await button('ทิ้งและออก').click();

    // 2. Post-draft Settings & Publish 5-step wizard (/my-surveys/project/settings)
    await page.goto(settingsUrl);
    await page.locator('#meta-category').selectOption('consumer_behavior');
    await page.locator('#meta-role').selectOption('student');
    await button('บันทึก').click();
    await expect(page.getByText('บันทึกข้อมูลโครงการเรียบร้อยแล้ว').first()).toBeVisible();

    await page.locator('.cp-wiz-step-btn', { hasText: 'กลุ่มเป้าหมาย' }).click();
    await page.getByRole('button', { name: 'หญิง', exact: true }).click();
    await page.locator('.cp-wiz-step-btn', { hasText: 'โควตาและงบประมาณ' }).click();
    await fits();
    await page.locator('#ps-target').fill('3');
    await page.locator('#ps-reward').fill('10');
    await button('บันทึก').click();
    await expect(button('เติมงบประมาณ 40.50 บาท')).toBeEnabled();
    await page.reload();
    await page.locator('.cp-wiz-step-btn', { hasText: 'โควตาและงบประมาณ' }).click();
    await expect(page.locator('#ps-target')).toHaveValue('3');

    await page.locator('.cp-wiz-step-btn', { hasText: 'จริยธรรมและตรวจ' }).click();
    await button('ตรวจความเสี่ยงเบื้องต้น').click();
    await button('ส่งให้ผู้ตรวจพิจารณา').click();
    await expect(page.getByText('รอผู้ดูแลตรวจสอบ')).toBeVisible();

    await page.locator('.cp-wiz-step-btn', { hasText: 'สรุปและเผยแพร่' }).click();
    await expect(button('เผยแพร่โครงการ')).toBeDisabled();
    approved=true;
    state.projectStatus='FUNDING_REQUIRED';
    await page.reload();
    await page.locator('.cp-wiz-step-btn', { hasText: 'โควตาและงบประมาณ' }).click();
    await button('เติมงบประมาณ 40.50 บาท').click();
    await page.locator('.cp-wiz-step-btn', { hasText: 'สรุปและเผยแพร่' }).click();
    await page.locator('.cp-publish-confirm input[type="checkbox"]').check();
    await button('เผยแพร่โครงการ').press('Enter');
    await expect(page.getByText('เผยแพร่โครงการแล้ว',{exact:true})).toBeVisible();
    const news = page.locator('[data-deedee="news"]');
    await expect(news).toBeVisible();
    await news.scrollIntoViewIfNeeded();
    await news.evaluate(image => image.decode());
    await fits();
    await page.reload();
    await expect(page.getByText(/โครงการเผยแพร่แล้ว/)).toBeVisible();
    await expect(news).toHaveCount(0);

    await page.goto(url);
    denied = true;
    await page.reload();
    await expect(page.getByRole('alert')).toContainText('ไม่มีสิทธิ์');
    await expect(page.getByRole('textbox')).toHaveCount(0);

    await page.goto('http://localhost/respond');
    await button('ตรวจสอบสิทธิ์ / กลับมาทำต่อ').click();
    await button('ถอนความยินยอม').click();
    await button('ยกเลิก').click();
    assert.deepEqual(actions,['read']);
    await button('ถอนความยินยอม').click();
    await button('ถอนและลบร่าง').click();
    await expect(page.getByRole('status')).toContainText('ถอนความยินยอมแล้ว');
    assert.deepEqual(actions,['read','withdraw']);
    assert.deepEqual(errors,[]);
    await page.close();
    console.log('Editor passed',width);
  }
} finally {
  await browser.close();
}
