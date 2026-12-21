// Render real workspace components against local fixtures without auth or API writes.
import { build } from 'esbuild';
import { chromium, expect } from '@playwright/test';
import assert from 'node:assert/strict';

const bundle = await build({
  stdin: { resolveDir: process.cwd(), loader: 'tsx', contents: `
    import './src/components/brand/palette.css';
    import {createRoot} from 'react-dom/client';
    import './src/components/profile-ui/workspace.css';
    import {HistoryClient} from './src/components/history/HistoryClient';
    import {MySurveysClient} from './src/components/surveys/MySurveysClient';
    import {CollectorAnalyticsClient} from './src/components/surveys/CollectorAnalyticsClient';
    import {ProjectResponsesClient} from './src/components/surveys/ProjectResponsesClient';
    import {ResponseForm} from './src/app/(app)/surveys/ResponseForm';
    import {SurveyList} from './src/app/(app)/surveys/SurveyList';
    const project = {id:'1', title:'หัวข้อแบบสอบถาม', category:'other', status:'PUBLISHED'};
    const views = {
      history: <HistoryClient initialHistory={[]} />,
      error: <HistoryClient initialHistory={[]} initialError="โหลดข้อมูลไม่ได้" />,
      projects: <MySurveysClient projects={[]} />,
      analytics: <CollectorAnalyticsClient projects={[]} />,
      responses: <ProjectResponsesClient project={project} questions={[]} responses={[]} />,
      list: <SurveyList items={[]} />,
      submitted: <ResponseForm initialAttempt={{state:'submitted'}} />,
      ready: <ResponseForm initialAttempt={{state:'ready'}} consent="ยินยอม" />,
    };
    createRoot(document.querySelector('main')).render(views[location.pathname.slice(1)]);
  ` },
  plugins: [{ name: 'local', setup(b) {
    b.onResolve({filter: /^next[/](link|navigation|dynamic)$/}, args => ({path: args.path, namespace: 'test'}));
    b.onLoad({filter: /.*/, namespace: 'test'}, a => ({
      contents: a.path === 'next/dynamic' ? 'export default ()=>()=>null' :
        "export default 'a'; export const useRouter=()=>({})",
    }));
  }}],
  bundle: true, jsx: 'automatic', write: false, outdir: 'out', external: ['/dashboard/*','/brand/*'],
  define: { 'process.env.NODE_ENV': '"production"' },
});
const file = ext => bundle.outputFiles.find(f => f.path.endsWith(ext)).text;
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage({reducedMotion:'reduce'});
  const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('**/*', route => {
    const path = new URL(route.request().url()).pathname;
    if (/^\/brand\/deedee\/\d\d-[a-z]+\.webp$/.test(path)) {
      return route.fulfill({path:'public'+path, contentType:'image/webp'});
    }
    if (route.request().resourceType() !== 'document') return route.abort();
    return route.fulfill({contentType:'text/html', body:`<!doctype html><meta charset="utf-8">
      <style>*{box-sizing:border-box}body{margin:0}main{padding:12px}${file('.css')}</style>
      <main class="td-work"></main><script>${file('.js')}</script>`});
  });
  for (const [path, pose] of Object.entries({
    history:'read', error:null, projects:'survey', analytics:'sit', responses:'rest',
    list:'rest', submitted:'success', ready:null,
  })) {
    await page.goto('http://localhost/'+path);
    await expect(page.locator('main')).not.toBeEmpty();
    const art = page.locator('[data-deedee]');
    await expect(art).toHaveCount(pose ? 1 : 0);
    if (!pose) continue;
    await expect(art).toHaveAttribute('data-deedee',pose);
    await expect(art).toHaveAttribute('alt','');
    await expect(art).toHaveCSS('pointer-events','none');
    await expect(art).toHaveCSS('animation-name','none');
    await art.scrollIntoViewIfNeeded();
    await art.evaluate(el => el.decode());
    for (const width of [320,375,768,1280]) {
      await page.setViewportSize({width,height:812});
      const result = await art.evaluate(el => {
        const a = el.getBoundingClientRect();
        return document.documentElement.scrollWidth <= innerWidth && a.left >= 0 && a.right <= innerWidth && a.width > 0 &&
          ![...document.querySelectorAll('a,button,input,select')].some(control => {
            const b = control.getBoundingClientRect();
            return b.width && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
          });
      });
      assert.ok(result, path+' at '+width);
    }
  }
  assert.deepEqual(errors,[]);
  console.log('DeeDee workspace checks passed');
} finally { await browser.close(); }
