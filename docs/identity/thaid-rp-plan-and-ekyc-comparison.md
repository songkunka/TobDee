# แผนการยืนยันตัวตน การขอเชื่อม ThaID ในฐานะ RP และการประเมินผู้ให้บริการ eKYC

> **สถานะปัจจุบัน: ปิดฟังก์ชันยืนยันตัวตนจริง (`IDENTITY_VERIFICATION_MODE = 'disabled'`)**
> ระบบ **ยังไม่ได้รับอนุญาตเป็น Relying Party (RP) ของ ThaID จากกรมการปกครอง (DOPA)** และ **ยังไม่ทราบราคาหรือทำสัญญากับผู้ให้บริการ eKYC เอกชนรายใด** — ได้ลบคอมโพเนนต์จำลอง (`MockSession`) และการสร้างเซสชันปลอม `mock-idv-...` ออกจากหน้า `/kyc` และ `POST /api/v1/identity/sessions` แล้ว และปิดฟังก์ชันจนกว่าสิทธิ์ เอกสาร และค่าใช้จ่ายจะได้รับการยืนยันครบถ้วน

---

## 1. สิ่งที่ขาดก่อนเปิดใช้งานจริง (Missing Prerequisites)

- [ ] **สิทธิ์การเป็น Relying Party (RP) ของ ThaID** (หรือสัญญาผู้ให้บริการ eKYC เอกชนที่ผ่านการตรวจสอบสิทธิ์และราคาแยกต่างหาก)
- [ ] **การยืนยันคุณสมบัติผู้ยื่นขอ (นักศึกษา/มหาวิทยาลัย vs นิติบุคคลจดทะเบียนในไทย)** และหนังสือรับรองหน่วยงาน
- [ ] **โครงสร้างค่าใช้จ่ายจริง** (ค่าเชื่อมต่อแรกเข้า, ค่าใช้จ่าย Sandbox/UAT, ค่าบริการต่อธุรกรรมใน Production)
- [ ] **ข้อมูลรับรองการเชื่อมต่อจริง (Credentials)** ที่ได้รับอนุมัติจากผู้ให้บริการ (`THAID_CLIENT_ID`, `THAID_CLIENT_SECRET`, `THAID_ISSUER_URL`, `THAID_REDIRECT_URI`, `THAID_SCOPES`, `IDENTITY_HASH_PEPPER`)
- [ ] **การผ่านทดสอบ UAT / Security Review / PDPA Notice** และผูก token exchange + JWKS verification บน `/api/v1/identity/callback`

---

## 2. User Journey (End-to-End ThaID RP Flow เมื่อได้รับอนุญาต)

1. **เข้าหน้า `/kyc`:** ผู้ใช้เห็นสถานะ 2 ส่วน (ส่วนที่ 1 ตั้งค่าข้อมูลจับคู่แบบสอบถาม, ส่วนที่ 2 ยืนยันตัวตนด้วยบัตรประชาชน) พร้อมคำชี้แจงขอบเขตข้อมูลที่จะตรวจสอบ (อายุ 18+ และรหัสป้องกันการตอบซ้ำ โดยไม่เก็บเลขบัตรประชาชนหรือภาพบัตร)
2. **เริ่มยืนยันตัวตน:** กดปุ่มยืนยันตัวตน → Frontend เรียก `POST /api/v1/identity/sessions` → Backend ตรวจ Readiness Gate, สร้าง PKCE (`S256`) + `state` + `nonce`, ผูก `HttpOnly` cookie อายุสั้น (10 นาที) และส่ง `authorizationUrl` ของ ThaID กลับมา
3. **ยืนยันบนแอป ThaID:** เบราว์เซอร์นำทางไปยัง ThaID (สแกน QR บนเดสก์ท็อป หรือ App-to-App บนมือถือ) ผู้ใช้ตรวจรายการข้อมูลที่ขออนุญาต (Scopes ขั้นต่ำ) และกดยินยอมบนแอป ThaID
4. **รับผลกลับที่ `/api/v1/identity/callback`:** ThaID ส่ง `code` + `state` กลับมา → Backend ตรวจ `state` ให้ตรงกับ cookie, แลก token แบบ Server-to-Server ด้วย `code_verifier` (PKCE) + `client_secret`, และตรวจลายเซ็น ID Token ด้วย JWKS ของ ThaID
5. **Data Minimization & Duplicate Check:**
   - คำนวณ `duplicate_signal_hash = HMAC-SHA256(pepper, normalized_pid)` และตรวจว่าไม่ซ้ำกับบัญชีอื่นที่ยืนยันแล้ว
   - ตรวจเกณฑ์อายุ >= 18 ปีจาก `birthdate` แล้ว **ทิ้งเลขบัตร 13 หลักและวันเกิดดิบทันทีใน memory**
   - บันทึกเฉพาะ `duplicate_signal_hash`, `provider_reference_hash`, `legal_verification_status = 'verified'`, `is_mock = false` ลงใน `identity_vault.user_identities`
6. **แสดงผลจริงบน `/kyc`:** แสดงสถานะยืนยันแล้ว (หรือแจ้งเหตุผลที่ชัดเจนหากผู้ใช้ยกเลิก, หมดเวลา, อายุไม่ถึง 18 ปี, หรือพบว่าบุคคลนี้ยืนยันตัวตนไว้กับบัญชีอื่นแล้ว)

---

## 3. Sequence Diagram (Decoupled Architecture)

```mermaid
sequenceDiagram
    autonumber
    actor User as ผู้ใช้งาน (TobDee)
    participant Core as TobDee Core App (/kyc)
    participant IdSvc as Isolated Identity Layer (/api/v1/identity/*)
    participant Vault as identity_vault (Restricted DB)
    participant ThaID as DOPA ThaID OIDC Server (RP Flow)

    User->>Core: เปิดหน้า /kyc และกดเริ่มยืนยันตัวตน
    Core->>IdSvc: POST /api/v1/identity/sessions
    IdSvc->>IdSvc: ตรวจ Readiness Gate (THAID_RP_APPROVED + Credentials)
    alt ยังไม่ได้รับสิทธิ์ RP หรือขาด Credentials
        IdSvc-->>Core: 503 CONFIG_NOT_CONFIGURED (missingRequirements)
        Core-->>User: ปิดการดำเนินการ (ไม่สร้างสถานะสำเร็จปลอม)
    else ได้รับสิทธิ์ RP และพร้อมเชื่อมต่อจริง
        IdSvc->>IdSvc: สร้าง state, nonce, PKCE (S256) + ตั้ง HttpOnly cookie
        IdSvc-->>Core: 201 { authorizationUrl, state }
        Core-->>User: Redirect ไปยัง ThaID
        User->>ThaID: ยืนยันตัวตนและยินยอมเฉพาะ Scopes ขั้นต่ำ
        ThaID-->>IdSvc: GET /api/v1/identity/callback?code=...&state=...
        IdSvc->>IdSvc: ตรวจ state + แลก Authorization Code (PKCE)
        IdSvc->>ThaID: POST /token (client_id, client_secret, code, code_verifier)
        ThaID-->>IdSvc: ID Token / Claims
        IdSvc->>IdSvc: Data Minimization (HMAC-SHA256 + 18+ check แล้วทิ้งข้อมูลดิบ)
        IdSvc->>Vault: บันทึกเฉพาะ duplicate_signal_hash + status='verified'
        IdSvc-->>User: Redirect กลับ /kyc พร้อมสถานะยืนยันจริง
    end
```

---

## 4. แผนขออนุญาตเป็น RP กับกรมการปกครอง (DOPA) และชุดคำถามสำคัญ

> **หมายเหตุ:** ห้ามสมมติว่าได้รับสิทธิ์หรือได้รับการยกเว้นค่าธรรมเนียมแล้ว ให้ใช้ชุดคำถามด้านล่างสอบถามกรมการปกครอง (DOPA) และหน่วยงานต้นสังกัดโดยตรงก่อนลงมือเชื่อมต่อ

### 4.1 คำถามเรื่องสิทธิ์ของผู้ยื่นขอ (โดยเฉพาะกรณีนักศึกษา / โครงงานวิจัย)
1. **คุณสมบัติผู้ขอเป็น RP:** ปัจจุบัน DOPA เปิดให้เฉพาะหน่วยงานรัฐและนิติบุคคลจดทะเบียนในไทยใช่หรือไม่?
2. **กรณีโครงงานนักศึกษา/วิจัย:** นักศึกษาสามารถยื่นขอเชื่อมต่อในนาม **มหาวิทยาลัย / คณะ / ศูนย์วิจัย** โดยใช้หนังสือรับรองจากสถาบันและอาจารย์ที่ปรึกษาได้หรือไม่?
3. **การต่อยอดเชิงพาณิชย์:** หากอนุมัติในขอบเขตการศึกษา/วิจัยแล้ว ภายหลังต้องการเปิดให้บริการสาธารณะหรือเชิงพาณิชย์ ต้องยื่นจดนิติบุคคลและขออนุมัติ RP ใหม่แยกต่างหากใช่หรือไม่?

### 4.2 คำถามเรื่องค่าใช้จ่าย Sandbox และ Production
1. **Sandbox / UAT:** มีค่าธรรมเนียมเปิดสิทธิ์ Sandbox หรือไม่ และให้บัญชีทดสอบ/โควตาทดสอบกี่รายการ?
2. **Production:** มีค่าแรกเข้า, ค่ารายปี, หรือค่าธรรมเนียมต่อธุรกรรม (Per-Authentication Fee) เท่าไร? มีเกณฑ์ยกเว้นหรืออัตราพิเศษสำหรับสถาบันการศึกษาหรือไม่?

### 4.3 คำถามเรื่องระยะเวลาอนุมัติและขั้นตอน (Approval Timeline)
1. ระยะเวลาพิจารณาเอกสารสิทธิ์ RP โดยเฉลี่ยกี่วันทำการ?
2. ต้องเตรียมเอกสารความมั่นคงปลอดภัยสารสนเทศ (เช่น Data Flow Diagram, PDPA Privacy Notice, Penetration Test / Security Checklist, Callback HTTPS Endpoint) ระดับใดก่อนได้รับ credentials Sandbox และก่อนขึ้น Production?

### 4.4 ขอบเขตข้อมูลที่ขออนุญาต (Minimum Scopes — PDPA Data Minimization)
- **ขอเฉพาะเท่าที่จำเป็นจริง:**
  - `openid` + claim สำหรับระบุตัวบุคคลแบบไม่ซ้ำ (เช่น `pid` เฉพาะใช้คำนวณ salted HMAC-SHA256 ใน memory แล้วทิ้งทันที เพื่อป้องกัน 1 คนสมัครหลายบัญชีมาตอบซ้ำ)
  - `birthdate` (เฉพาะคำนวณเกณฑ์อายุ >= 18 ปี ใน memory แล้วทิ้งวันเกิดดิบ)
- **ไม่ขอและไม่จัดเก็บ:** ที่อยู่ตามทะเบียนบ้าน, เลขหลังบัตร (Laser Code), รูปถ่ายบัตรประชาชน, ศาสนา, หรือข้อมูลชีวมิติ

---

## 5. การแยกส่วนการเชื่อมต่อจากระบบหลัก (Decoupled Architecture)

- **ขอบเขตโค้ดแยกชัด:**
  - `src/modules/identity/readiness.ts` — ตรวจสิทธิ์และสถานะการเชื่อมต่อ
  - `src/modules/identity/data-minimization.ts` — PKCE + HMAC-SHA256 Data Minimization
  - `src/modules/identity/thaid-rp.ts` — OIDC Authorization URL & callback parser ของ ThaID RP
  - `src/app/api/v1/identity/*` — endpoints แยกอิสระจากระบบแบบสอบถามและกระเป๋าเงิน
- **ขอบเขตฐานข้อมูลแยกชัด:**
  - ตาราง `identity_vault.user_identities` ถูก `REVOKE ALL` จาก `PUBLIC, anon, authenticated` และเปิด RLS `deny_all` เข้าถึงได้เฉพาะ `service_role` เท่านั้น
  - ตารางงานวิจัย (`survey_responses`, `respondent_profiles`) ใช้ `pseudonym_id` และไม่เคยเชื่อมเข้าถึงข้อมูลใน `identity_vault`

---

## 6. ผู้ให้บริการ eKYC เอกชน (ทางเลือกแยกต่างหาก — ไม่ถือว่าเชื่อม ThaID ได้อัตโนมัติ)

> **ข้อควรระวังสำคัญ:** การใช้ผู้ให้บริการ eKYC เอกชน **ไม่ถือว่าเชื่อมต่อ ThaID ได้โดยอัตโนมัติ** ผู้ให้บริการแต่ละรายใช้กลไกยืนยันตัวตนต่างกัน (เช่น OCR บัตร + Liveness/Face Match, เชื่อม DOPA D-BORA, หรือเป็นตัวกลาง NDID) ซึ่งมีข้อกำหนดกฎหมาย สิทธิ์ผู้ใช้งาน และราคาต่างกันทั้งหมด

| เกณฑ์ที่ต้องตรวจสอบแยกทีละราย | คำถามสำคัญที่ต้องยืนยันก่อนเลือกใช้ |
|---|---|
| **สิทธิ์และประเภทลูกค้า** | รับลูกค้าบุคคลธรรมดา/โครงงานนักศึกษาหรือไม่ หรือบังคับเฉพาะนิติบุคคลจดทะเบียน (บริษัท/หจก.)? |
| **กลไกตรวจยืนยันจริง** | ตรวจด้วยวิธีใด (OCR+Liveness เท่านั้น / ตรวจสถานะบัตรกับ DOPA / NDID / ThaID) และรองรับการกันบัญชีซ้ำโดยไม่ให้เราเก็บเลขบัตรดิบได้หรือไม่? |
| **ราคาและขั้นต่ำ** | ค่าแรกเข้า (Setup Fee), ค่าบริการขั้นต่ำรายเดือน (Minimum Commitment), และราคาต่อรายการ (Per-KYC) กี่บาท? |
| **PDPA และการจัดเก็บข้อมูล** | ผู้ให้บริการเก็บภาพบัตร/ใบหน้าไว้นานเท่าไร มีสัญญาประมวลผลข้อมูล (DPA) หรือไม่ และสามารถส่งกลับเฉพาะสถานะ + รหัสอ้างอิงที่แฮชแล้วได้หรือไม่? |
| **ข้อจำกัดทางเทคนิค** | มี Sandbox ให้ทดสอบฟรีหรือไม่, รองรับ Webhook/Callback ฝั่ง Server-to-Server หรือไม่, และมี SLA กี่วินาที? |
