# คู่มือการตั้งค่าและเปิดใช้งานระบบยืนยันตัวตน eKYC (Multi-Provider)

เอกสารนี้สรุปขั้นตอนการตั้งค่า **ระบบยืนยันตัวตน eKYC แบบสลับผู้ให้บริการได้** ของตอบดี (TobDee) สำหรับผู้พัฒนา/เจ้าของระบบ โดยรองรับ 4 โหมดผ่านตัวแปร `IDENTITY_VERIFICATION_MODE`:

| ค่า `IDENTITY_VERIFICATION_MODE` | บทบาท | รูปแบบการใช้งาน |
|---|---|---|
| `disabled` *(ค่าเริ่มต้น)* | ปิดใช้งานอย่างปลอดภัย | คืนค่า `503` ทุก endpoint การสร้างเซสชัน/ตรวจเอกสาร ไม่สร้างผลปลอม |
| `didit` *(แนะนำ — ผู้ให้บริการหลัก)* | Didit v3 Hosted KYC | ส่งผู้ใช้ไปยังหน้ายืนยันตัวตนของ Didit แล้วรับผลผ่าน Webhook + Server-to-Server Sync |
| `iapp` *(ผู้ให้บริการสำรองในไทย)* | iApp Technology v3 Embedded KYC | ถ่าย/อัปโหลดบัตรประชาชนไทย + เซลฟี่ในหน้า `/kyc` ประมวลผลในหน่วยความจำเท่านั้น |
| `thaid_rp` *(แผนระยะยาว)* | DOPA ThaID Relying Party | OIDC + PKCE สำหรับเมื่อได้รับอนุมัติสิทธิ์ RP จากกรมการปกครอง |

---

## หลักการคุ้มครองข้อมูลส่วนบุคคล (PDPA Data Minimization)

- ระบบตรวจสอบเฉพาะ **อายุ 20 ปีบริบูรณ์ขึ้นไป** (บรรลุนิติภาวะตาม ป.พ.พ. มาตรา 19) และ **ความไม่ซ้ำของตัวตนข้ามบัญชี**
- **ไม่จัดเก็บ** เลขบัตรประชาชน 13 หลักดิบ, วันเดือนปีเกิดเต็ม, เลขหลังบัตร (Laser Code), รูปถ่ายบัตรประชาชน หรือรูปเซลฟี่ ลงในฐานข้อมูล Storage หรือ Log
- ค่าที่จัดเก็บใน `identity_vault.user_identities` (เข้าถึงได้เฉพาะ `service_role` เท่านั้น) มีเพียง:
  - `duplicate_signal_hash = HMAC-SHA256(IDENTITY_HASH_PEPPER, 'pid:' + normalized13DigitId)`
  - `provider_reference_hash = HMAC-SHA256(IDENTITY_HASH_PEPPER, provider + ':' + sessionOrAttemptId)`
  - สถานะการยืนยัน (`verified` / `pending` / `rejected`) และชื่อผู้ให้บริการ

---

## ขั้นตอนที่ 1: สร้าง `IDENTITY_HASH_PEPPER` (ทำครั้งเดียวและเก็บรักษาเป็นความลับ)

ห้ามเปลี่ยนค่า `IDENTITY_HASH_PEPPER` หลังเริ่มมีผู้ใช้ยืนยันตัวตนแล้ว มิฉะนั้นรหัสป้องกันบัญชีซ้ำจะไม่สามารถเทียบกับรายการเดิมได้

รันคำสั่งนี้ใน PowerShell เพื่อสุ่มค่าลับ 64 ตัวอักษร (256-bit):

```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

นำค่าที่ได้ไปใส่ในตัวแปร `IDENTITY_HASH_PEPPER` (Server-only เท่านั้น ห้ามขึ้นต้นด้วย `NEXT_PUBLIC_`)

---

## ขั้นตอนที่ 2A: ตั้งค่า Didit v3 (แนะนำ — ผู้ให้บริการหลัก)

1. สมัครบัญชีนักพัฒนาที่ [Didit Business Console](https://business.didit.me)
2. ไปที่เมนู **Workflows** → สร้าง Workflow ใหม่ที่เปิดใช้งาน 3 ขั้นตอน:
   - **ID Verification** (รองรับบัตรประชาชนไทย)
   - **Liveness Detection** (Passive หรือ 3D Liveness)
   - **Face Match** (เทียบใบหน้ากับภาพบนบัตร)
   - คัดลอก **Workflow ID (UUID)** เก็บไว้สำหรับ `DIDIT_WORKFLOW_ID`
3. ไปที่เมนู **Developers → API Keys** → คัดลอก **API Key** เก็บไว้สำหรับ `DIDIT_API_KEY`
4. ไปที่เมนู **Developers → Webhooks** → เพิ่มปลายทาง Webhook:
   - **Webhook URL:** `https://<โดเมนของคุณ>/api/v1/identity/webhooks/didit`
   - **Version:** เลือกเวอร์ชันที่ส่งหัวข้อ `X-Signature-V2` และ `X-Timestamp`
   - คัดลอก **Webhook Secret (`secret_shared_key`)** เก็บไว้สำหรับ `DIDIT_WEBHOOK_SECRET`
5. ตั้งค่าตัวแปรใน `.env.local` (สำหรับเครื่องพัฒนา) หรือ Netlify Environment Variables (สำหรับ Production):

```dotenv
IDENTITY_VERIFICATION_MODE=didit
IDENTITY_HASH_PEPPER=<ค่าลับ-64-ตัวอักษรจากขั้นตอนที่-1>
DIDIT_API_KEY=<Didit-API-Key>
DIDIT_WORKFLOW_ID=<Didit-Workflow-UUID>
DIDIT_WEBHOOK_SECRET=<Didit-Webhook-Secret>
DIDIT_API_BASE_URL=https://verification.didit.me
```

> **หมายเหตุสำหรับการพัฒนาบนเครื่อง (`http://localhost:3000`):**
> เมื่อผู้ใช้ทำรายการบนหน้า Didit เสร็จและถูกส่งกลับมาที่ `/kyc?kyc_return=1` หน้า `/kyc` จะเรียก `GET /api/v1/identity/status?sync=1` เพื่อให้เซิร์ฟเวอร์ดึงผลจาก Didit API โดยตรง (`GET /v3/session/{session_id}/decision/`) จึงใช้งานได้ครบวงจรบน `localhost` แม้ยังไม่มี public webhook tunnel

---

## ขั้นตอนที่ 2B: ตั้งค่า iApp Technology v3 (ผู้ให้บริการสำรองในไทย)

1. สมัครบัญชีและเปิดใช้บริการที่ [iApp Technology](https://iapp.co.th)
2. เปิดสิทธิ์ API 3 ตัวในชุด eKYC v3:
   - **Thai National ID Card OCR (Front):** `POST /v3/store/ekyc/thai-national-id-card/front`
   - **Face Passive Liveness Detection:** `POST /v3/store/ekyc/face-passive-liveness`
   - **Face Verification:** `POST /v3/store/ekyc/face-verification`
3. คัดลอก **API Key** แล้วตั้งค่าตัวแปรสภาพแวดล้อม:

```dotenv
IDENTITY_VERIFICATION_MODE=iapp
IDENTITY_HASH_PEPPER=<ค่าลับ-64-ตัวอักษรจากขั้นตอนที่-1>
IAPP_API_KEY=<iApp-API-Key>
IAPP_API_BASE_URL=https://api.iapp.co.th
IAPP_FACE_MATCH_THRESHOLD=37
IAPP_LIVENESS_MIN_SCORE=0.7
```

4. เมื่อเปิด `IDENTITY_VERIFICATION_MODE=iapp` หน้า `/kyc` จะแสดงขั้นตอนถ่าย/อัปโหลดภาพด้านหน้าบัตรประชาชนไทยและถ่ายเซลฟี่ภายในเว็บ ส่งเข้า `POST /api/v1/identity/iapp/verify` ซึ่งตรวจสอบชนิดไฟล์ (JPEG/PNG/WebP), ขนาดไม่เกิน 5 MB, Magic Bytes, เลขบัตร 13 หลักตามสูตร Modulus-11, แปลงปี พ.ศ. เป็น ค.ศ. เพื่อตรวจอายุ 20 ปีบริบูรณ์ขึ้นไป และล้างบัฟเฟอร์ภาพออกจากหน่วยความจำทันทีหลังประมวลผลเสร็จ

---

## ขั้นตอนที่ 3: กฎ Strict KYC Gate ก่อนเริ่มทำแบบสอบถาม

- เมื่อ `IDENTITY_VERIFICATION_MODE` พร้อมใช้งาน (`didit`, `iapp`, หรือ `thaid_rp`) ระบบจะเปิด **Strict KYC Gate** อัตโนมัติทั้งหน้า `/surveys/[id]` และ `POST /api/v1/surveys/[id]/start`
- หากต้องการบังคับใช้ KYC Gate แม้ยังตั้งโหมดเป็น `disabled` ให้ตั้ง `REQUIRE_KYC_FOR_SURVEYS=true`
- บัญชีที่ยังไม่ยืนยันตัวตนจริง (`status !== 'verified'` หรือหมดอายุ หรือเป็นข้อมูลเก่าที่ไม่ใช่ผู้ให้บริการจริง) จะถูกปฏิเสธด้วย `403 ERR_FORBIDDEN` (`reason: 'kyc_verification_required'`, `redirectTo: '/kyc'`)

---

## ขั้นตอนที่ 4: การทดสอบบนเครื่องและการขึ้นระบบบน Netlify

### ทดสอบบนเครื่อง (Localhost)
1. ตรวจสอบว่าพอร์ต `3000` ว่าง และรันเซิร์ฟเวอร์พัฒนาด้วยคำสั่งปลอดภัย:
   ```powershell
   npm run dev:safe
   ```
2. เข้าสู่ระบบบัญชีผู้ใช้ทั่วไป → ไปที่ `/kyc` → ดำเนินการยืนยันตัวตนตามผู้ให้บริการที่เลือก
3. ตรวจสอบผลลัพธ์:
   - หน้า `/kyc` เปลี่ยนสถานะเป็นยืนยันแล้ว (`2/2 ขั้นตอน` เมื่อกรอกโปรไฟล์ครบ)
   - ตาราง `identity_vault.user_identities` มีเฉพาะ `duplicate_signal_hash`, `provider_reference_hash`, `legal_verification_status = 'verified'`, `is_mock = false` (ไม่มีเลขบัตรดิบและไม่มีวันเกิดเต็ม)
   - ทดสอบใช้บัตรใบเดียวกันกับบัญชีที่ 2 → ระบบต้องปฏิเสธด้วยเหตุผล `duplicate_identity_detected`

### ตั้งค่าบน Netlify (Production)
1. เปิด **Netlify Dashboard → Site configuration → Environment variables**
2. เพิ่มตัวแปร Server-only (`IDENTITY_VERIFICATION_MODE`, `IDENTITY_HASH_PEPPER`, และชุด `DIDIT_*` หรือ `IAPP_*`) โดยตั้ง Scope เป็น **Functions / Runtime** (ห้ามใส่ prefix `NEXT_PUBLIC_`)
3. ตรวจสอบว่า `NEXT_PUBLIC_SITE_URL` ตรงกับโดเมนจริง (`https://...`) เพื่อให้ Redirect / Callback URL และ CSRF Origin Check ทำงานถูกต้อง
4. สั่ง **Trigger deploy** ใหม่เพื่อให้ค่าสภาพแวดล้อมมีผล

---

## ขั้นตอนที่ 5: Checklist อัปเดตประกาศความเป็นส่วนตัว (`/privacy`) ก่อนเปิดรับผู้ใช้จริง

เมื่อเปิดใช้งานผู้ให้บริการ eKYC จริงใน Production ให้อัปเดตรายชื่อผู้ประมวลผลข้อมูล 1 บรรทัดในไฟล์ `src/app/(public)/privacy/page.tsx` ใต้หัวข้อ **`ผู้ประมวลผลข้อมูล โครงสร้างพื้นฐาน และการโอนข้อมูลไปยังต่างประเทศ (มาตรา 28–29)`** เพื่อความโปร่งใสตาม PDPA มาตรา 23 และ 28–29:

- [ ] **กรณีเปิดใช้ Didit (`IDENTITY_VERIFICATION_MODE=didit`):** เพิ่มรายการต่อไปนี้ในอาร์เรย์ `items` ของหัวข้อผู้ประมวลผลข้อมูล:
  > `'Didit (eKYC): ให้บริการตรวจสอบเอกสารยืนยันตัวตนและความมีชีวิตของใบหน้าเมื่อคุณเลือกยืนยันตัวตนบนหน้า /kyc โดยตอบดีรับเฉพาะผลยืนยัน สถานะอายุ 20 ปีบริบูรณ์ขึ้นไป และรหัสแฮชแบบย้อนกลับไม่ได้เพื่อป้องกันบัญชีซ้ำ โดยไม่จัดเก็บภาพบัตรประชาชนหรือเลขบัตร 13 หลักในฐานข้อมูลของตอบดี'`
- [ ] **กรณีเปิดใช้ iApp Technology (`IDENTITY_VERIFICATION_MODE=iapp`):** เพิ่มรายการต่อไปนี้แทน:
  > `'iApp Technology (eKYC): ให้บริการอ่านข้อมูลหน้าบัตรประชาชน ตรวจจับใบหน้าจริง และเทียบใบหน้าแบบประมวลผลชั่วคราวเมื่อคุณกดส่งคำขอยืนยันตัวตนบนหน้า /kyc โดยตอบดีไม่จัดเก็บภาพบัตรประชาชน ภาพเซลฟี่ หรือเลขบัตรประชาชน 13 หลักดิบไว้ในฐานข้อมูลหรือพื้นที่เก็บไฟล์'`
- [ ] ตรวจสอบลิงก์หน้า `/privacy` บนหน้า `/kyc` และอัปเดตวันที่มีผลบังคับใช้ของประกาศความเป็นส่วนตัวหากจำเป็น
