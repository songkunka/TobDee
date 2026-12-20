# TobDee 7.4 — Staging เท่านั้น

การลงฐานผ่าน SQL Editor ในโปรเจกต์ tobdee-staging (eu-west-2) ใช้แผน 7.3/new.sql ที่ผ่านการตรวจ โดยตั้งค่าแผน empty-staging ใน transaction และตรวจฐานว่างก่อนเริ่ม ผลซ้อม stage74-rehearsed-0 หลัง rollback ผลติดตั้ง stage74-installed-33 หลัง commit ตรวจ RLS 33 ตาราง public และ 3 ตาราง identity_vault, 52 policies ใน public และสิทธิ์ RPC ทดลอง 5 ตัวภายใน transaction ก่อน commit ไม่มีการลงซ้ำผ่าน CLI หรือแก้ migration history อัตโนมัติ ห้าม replay ทั้งโฟลเดอร์

SHA-256 ของต้นทาง new.sql หลังปรับเป็น LF ก่อนใส่ guard สำหรับรอบนี้
`3869f2e22cab2f289386f73cbab19246b18ceb8f1c27ebfce4eb6a8dde8dc45f`

## วิธีใช้ในเครื่อง

รันจาก TobDee-integration ด้วย Node 24 ขึ้นไป ไฟล์ .env.staging.local อยู่นอก Git แยกจาก .env.local ใช้ Publishable และ Secret จากโปรเจกต์ Staging โดยเก็บในตัวแปรเดิม NEXT_PUBLIC_SUPABASE_ANON_KEY กับ SUPABASE_SERVICE_ROLE_KEY ตามลำดับ ห้ามใส่ secret ในตัวแปร NEXT_PUBLIC หรือส่งคีย์ในแชต ตรวจการ sync ของโฟลเดอร์ OneDrive ตามนโยบายของผู้ใช้ด้วย

- `node supabase/plans/7.4/staging.mjs check` อ่าน metadata และตรวจ bucket ไม่มีการสร้างข้อมูล
- `node supabase/plans/7.4/staging.mjs dev` เปิด Next บน 127.0.0.1 พอร์ต 3074 เท่านั้น ต้องมี bucket ก่อน หลีกเลี่ยงการเปิด Next dev ซ้อนใน worktree เดียวกันเพราะใช้ .next-dev ร่วมกัน คำสั่ง npm run dev ปกติยังอ่าน environment เดิม
- `node supabase/plans/7.4/staging.mjs init` ทำงานแบบเขียน สร้าง bucket เฉพาะเมื่อขาดและไม่แก้ไข bucket เดิม อัปโหลด PNG สังเคราะห์ สร้างบัญชีทดสอบสองบัญชีโดยไม่ส่งเมล ทดสอบ owner และผู้ใช้อื่น พร้อมโครงการร่างและโควตา เพิ่ม --app เมื่อเปิดเซิร์ฟเวอร์ Staging ในเครื่องแล้วเพื่อตรวจ session กับ API ของ TobDee ด้วย
- ทุกครั้งที่เรียก init จะเพิ่มข้อมูลทดสอบชุดใหม่และไม่ลบชุดเดิม รหัสผ่านเป็นค่าสุ่มชั่วคราว ไม่บันทึกลงไฟล์ บัญชีใช้โดเมน example.invalid และ app_metadata.fixture เป็น tobdee-74 เอกสารทดสอบอยู่ใน synthetic/ ไม่มีการเปิดใช้งาน provider จริงหรือการจ่ายเงิน
- หากพบปัญหา ให้หยุดใช้ตัวเปิด Staging และหยุดการเขียนก่อนตรวจ diff คงข้อมูลในฐานไว้ ดูแนวทางระงับ RPC ใน ../7.3/README.md แผน pause ไม่ทำหน้าที่ย้อน schema หลัง commit
