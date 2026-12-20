# TobDee — ตั้งค่า Development, Staging และ Production

แผนนี้ใช้ Netlify โปรเจกต์เดิมและ Branch Deploy ของ develop โดยแยก Supabase สองโปรเจกต์ ไม่มีขั้นตอนใดในไฟล์นี้ทำงานอัตโนมัติ

## ลำดับที่ปลอดภัย

1. รักษา Supabase ปัจจุบันเป็น Production ตรวจ Project URL และ Project Reference ใน Dashboard ด้วยตัวเอง เก็บค่าปัจจุบันไว้สำหรับย้อนกลับในที่เก็บความลับ ห้ามส่ง key ในแชตหรือแนบภาพหน้าตั้งค่าที่มี key
2. ที่ Supabase Dashboard เลือก New project ในองค์กรที่ต้องการ ตั้งชื่อ tobdee-staging เลือกภูมิภาคที่เหมาะสม สร้างรหัสผ่านฐานข้อมูลใหม่และเก็บใน password manager ตรวจค่าใช้จ่ายก่อนกดยืนยัน ไม่คัดลอกแถวข้อมูลผู้ใช้จริง
3. จาก Connect หรือ Project Settings > API Keys ของโปรเจกต์ใหม่ จัดเตรียม URL, publishable/anon key และ secret/service_role key ตาม SDK ที่รองรับ เก็บ key ฝั่งเซิร์ฟเวอร์แยกจาก key สาธารณะ สำหรับชื่อตัวแปรเดิมให้ใช้ชนิด key ที่ตรงกับโปรเจกต์และตรวจ SDK ก่อนเปลี่ยนรูปแบบ key ห้ามใช้รหัสผ่านฐานข้อมูลแทน API key
4. ตรวจว่า Project Ref สองค่าแตกต่างกัน อ้างอิงจากส่วนหน้า .supabase.co ของ URL มาตรฐาน ใช้ตัวอักษรเล็กและตัวเลข 20 ตัว ห้ามใส่ URL ทั้งเส้นในตัวแปร REF ไม่รองรับ custom domain สำหรับการยืนยันฐานในรุ่นนี้
5. วางแผน schema และ RLS ตาม Prompt 7.3 ก่อนนำ migration ไปใช้กับ Staging ตาม Prompt 7.4 อย่ารันทุกไฟล์ซ้ำในฐานเดิม อย่าใช้ demo seed กับ Production เริ่มด้วยชุด Provider ปิดทุกตัวและยังไม่เปิดให้คนทั่วไปสมัครหรือทดสอบ
6. ตรวจตารางและสิทธิ์ รวมถึง RPC sandbox_response, save_survey_draft, configure_sandbox_survey, publish_sandbox_survey และ post_double_entry_tx ต้องตรวจสิทธิ์เรียกจริงและ transaction ใน Staging ตรวจ private bucket ethics-docs พร้อมนโยบายไฟล์ทดสอบที่จำกัดประเภทและขนาด ก่อนเปิดอัปโหลด ห้ามใช้บัตรหรือเอกสารจริง
7. หลังได้รับอนุญาตสำหรับ Git และการเผยแพร่แล้ว จึงเตรียม branch develop จากฐาน main พร้อมงานที่ผ่านการตรวจ อย่าเปิด Branch Deploy ก่อนกำหนดค่าของแต่ละ context ใช้เฉพาะสาขาที่ไว้ใจได้และควบคุมสิทธิ์ push

## Netlify

1. เปิดโปรเจกต์ tobdee > Project configuration > Environment variables ตรวจค่าเดิมทีละชื่อโดยไม่ส่งออกไฟล์ลง repo เอาค่า Production ออกจากบริบท All / shared / Preview ที่ไม่เกี่ยวข้องโดยระวังไม่ให้บริบท Production ขาดค่า อย่าเปิดให้โค้ดจาก PR ที่ไม่ไว้ใจเข้าถึง key ของฐานใด ๆ
2. กำหนดค่าชุด Production เฉพาะ production branch main และชุด Staging เฉพาะ Branch ที่ชื่อ develop ใช้ค่าระดับ branch เฉพาะเจาะจง อย่าใส่ production key เป็น default สำหรับ branch ใหม่ หากแพลนจำกัดการแยกค่า ให้หยุดก่อนเปิด Branch Deploy และออกแบบการแยกไซต์ใหม่
3. NEXT_PUBLIC_* เป็นข้อมูลที่เบราว์เซอร์อ่านได้และถูกฝังตอน build ให้มีค่าเดียวกันที่ Builds และ Functions ส่วน APP_ENV, REF, flags และ provider modes ใช้ที่ Functions และ Builds สำหรับ SSR และการสร้างหน้า ส่วน SUPABASE_SERVICE_ROLE_KEY ใช้เฉพาะ server ให้จำกัด scope เป็น Functions หากทำได้ ห้ามใส่ใน NEXT_PUBLIC_*, netlify.toml, Git หรือ log หากแยก scope ไม่ได้ให้ใช้เฉพาะบริบทของ branch ที่ไว้ใจได้และตรวจความเสี่ยงก่อนบันทึก
4. หลังอนุญาตให้ deploy ที่ Project configuration > Developer settings > Continuous deployment > Branches and deploy contexts คง production branch เป็น main เปิด Branch deploys เฉพาะ develop ตรวจค่า build เดิมของ Next.js ก่อนบันทึก การเปิดหรือ push อาจเริ่ม build อัตโนมัติ
5. ตรวจ URL จริงจากหน้า Deploys ใช้ origin ที่เสถียรของ branch เช่น https://develop--tobdee.netlify.app หากระบบจัดชื่อเช่นนี้จริง อย่าใช้ URL ชั่วคราวของ commit แทน URL หลัก ตรวจการจำกัดผู้เข้าชม Staging ตามแผนที่ใช้ URL แยกอย่างเดียวไม่ได้จำกัดผู้เข้าชม
6. ถ้าเปลี่ยนค่าตัวแปรต้อง build และ deploy ใหม่เฉพาะบริบทที่ตั้งใจเมื่อได้รับอนุญาต ตรวจว่าเว็บหลักยังชี้ไป commit เดิมระหว่างทดสอบ

## ค่าที่ต้องใช้

| ชื่อ | Development บนฐานในเครื่อง | Staging สาขา develop | Production สาขา main |
|---|---|---|---|
| APP_ENV และ NEXT_PUBLIC_APP_ENV | development | staging | production |
| NEXT_PUBLIC_SITE_URL | http://localhost:3000 | origin ของ branch | https://tobdee.netlify.app หรือโดเมนหลักจริง |
| NEXT_PUBLIC_SUPABASE_URL | URL loopback | URL ฐานทดสอบ | URL ฐานเดิม |
| NEXT_PUBLIC_SUPABASE_ANON_KEY | public key ในเครื่อง | public key ทดสอบ | public key เดิม |
| SUPABASE_SERVICE_ROLE_KEY | server key ในเครื่อง | server key ทดสอบ | server key เดิม |
| STAGING_SUPABASE_PROJECT_REF | เว้นว่าง | ref ทดสอบ | เว้นว่าง |
| PRODUCTION_SUPABASE_PROJECT_REF | เว้นว่าง | ref เดิมเพื่อกันสลับฐาน | ref เดิม |
| ALLOW_SANDBOX_WRITES | false | false ระหว่างเตรียม | false |
| IDENTITY_PROVIDER_MODE | not_configured | not_configured | not_configured |
| PAYMENT_PROVIDER_MODE | not_configured | not_configured | not_configured |
| AI_PROVIDER_MODE | not_configured | not_configured | not_configured |
| NOTIFICATION_PROVIDER_MODE | not_configured | not_configured | not_configured |

หากจะทดสอบผ่าน localhost กับฐาน Staging ให้ใช้ชุด Staging ทั้งชุดใน .env.local เฉพาะเครื่อง แล้วเปลี่ยน NEXT_PUBLIC_SITE_URL เป็น http://localhost:3000 อย่าสลับเฉพาะ key หรือเฉพาะ URL ปิดและเปิด dev server ใหม่ด้วยขั้นตอนของโครงการหลังเปลี่ยนค่า

เมื่อผ่านการตรวจฐานทดสอบและได้รับอนุญาตแล้วจึงเปิดชุดต่อไปนี้พร้อมกันใน Staging หรือ Development ที่ชี้ไปฐาน loopback เท่านั้น

```dotenv
ALLOW_SANDBOX_WRITES=true
IDENTITY_PROVIDER_MODE=mock
AI_PROVIDER_MODE=mock
NOTIFICATION_PROVIDER_MODE=mock
PAYMENT_PROVIDER_MODE=sandbox
```

ค่า local และ sandbox เดิมของ APP_ENV จะอ่านเป็น development เท่านั้น ค่า live และ thaid ไม่เปิดบริการจริงและถือว่าตั้งค่าผิด ระบบอ่าน CONTEXT และ BRANCH เมื่อมีให้ใช้ โดยยอมรับ branch-deploy กับ develop สำหรับ Staging และ production กับ main สำหรับ Production ไม่ต้องกำหนดค่า system variables เหล่านี้เอง การแยกค่าใน Netlify ยังจำเป็นเพราะ runtime อาจไม่ได้รับตัวแปรของช่วง build

## Supabase Auth

- ที่ Authentication > URL Configuration ของ Staging ตั้ง Site URL เป็น origin ของ branch จริง เพิ่ม Redirect URLs สำหรับ /auth/callback ของ origin นี้และ http://localhost:3000/auth/callback ถ้าต้องทดสอบในเครื่อง
- รองรับ query next ที่แอปสร้าง เช่น /auth/callback?next=%2Fsurveys และ /auth/callback?next=%2Fmy-surveys%2Fcreate ตรวจ allowlist กับ URL ที่ส่งจริง ใช้ origin และ path เฉพาะเจาะจง หลีกเลี่ยง wildcard ครอบคลุมทุกไซต์
- ตรวจ Email provider และการยืนยันอีเมลด้วยบัญชีทดสอบเฉพาะ Staging ส่วน Google ให้ใช้ OAuth client แยกเมื่อพร้อม โดยใช้ callback ของ Supabase ที่แสดงในหน้า Google provider เป็น authorized redirect URI ฝั่ง Google อย่าใช้ callback ของ Next.js แทน
- ห้ามนำผู้ใช้หรือ token จาก Production มาใช้ใน Staging ระบบ Login เดิมยังสื่อสารกับ Auth และอาจสร้าง session, บันทึก audit หรือสร้างผู้ใช้ Auth ผ่าน OAuth ได้ ปิดการสมัครที่ Supabase หากยังไม่พร้อมรับผู้ใช้ การปิด Sandbox ในเว็บไม่ได้ปิด Supabase Auth หรือบังคับ RLS แทนฐานข้อมูล

## ตรวจผลก่อนเปิดทดสอบ

เปิด /api/health และ /api/v1/health เทียบฟิลด์ระดับบนกับ data ของ v1 ค่า HTTP 200 แสดงว่าเส้นทางทำงานเท่านั้น ตรวจ issues, appEnv, providers, accountWrites, sandboxWrites และ liveServices

- Production ที่ตั้งค่าถูกต้อง ให้ issues ว่าง, accountWrites เป็น true, sandboxWrites และ liveServices เป็น false, providers ทุกตัวเป็น not_configured
- Staging ก่อนเปิดทดลอง ให้ sandboxWrites เป็น false และเมื่อกำหนดเป้าหมายถูกต้องสามารถเขียนข้อมูลบัญชีได้แล้ว จึงต้องจำกัดการเข้าถึงระหว่างเตรียม
- Staging หลังเปิดชุดทดลอง ให้ issues ว่าง, sandboxWrites เป็น true และ liveServices เป็น false ตรวจ login และ next แยกจากงานทดสอบธุรกรรม
- development_requires_loopback หมายถึงเครื่องพัฒนาชี้ฐานภายนอก ปิดการเขียนของแอปที่มีการป้องกันไว้ ให้ใช้ฐานในเครื่องหรือชุด Staging ที่จับคู่ครบ
- environment_mismatch, build_runtime_mismatch หรือ deploy_context_mismatch ให้ตรวจ APP_ENV ทั้งสองค่า, scope เวลา build และ runtime, branch และ context
- staging_target_mismatch หรือ production_target_mismatch ให้ตรวจ URL กับ REF ทั้งสอง ห้ามแก้ด้วยการนำ ref เดิมใส่ทั้งสองช่อง
- provider_configuration_invalid หรือ production_forbids_trials ให้กลับไปใช้ชุดปิดทั้งหมด ตรวจ invalid_write_flag และ service_configuration_missing โดยไม่พิมพ์ค่า key
- หากผิดปกติหยุดการทดสอบ ปิดการเข้าถึง Staging คืน flag และโหมดทั้งสี่เป็นชุดปิด แล้ว build ใหม่ตามสิทธิ์ ตรวจ health อีกครั้ง หากสงสัยว่าชี้ผิดฐาน ให้ตรวจ audit ก่อนทำอย่างอื่น อย่าแก้ข้อมูลหรือรัน migration ย้อนกลับเอง

Health ตรวจเฉพาะค่ากำหนด ไม่ได้ตรวจว่า key ถูกต้องจริง ตารางครบ RLS ถูกต้อง หรือ provider ใช้งานได้ การเผยแพร่จริงและธุรกรรมเงินจริงยังปิดอยู่

## เอกสารอ้างอิง

- [Netlify — Environment variables and deploy contexts](https://docs.netlify.com/build/environment-variables/overview/)
- [Netlify — Branch deploys](https://docs.netlify.com/manage/domains/configure-domains/configure-an-automatic-subdomain-for-deploys/)
- [Supabase — API keys](https://supabase.com/docs/guides/getting-started/api-keys)
- [Supabase — Redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls)
