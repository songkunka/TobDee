# แผนสถาปัตยกรรมยืนยันตัวตนแบบ Multi-Provider eKYC (Didit v3, iApp v3 และ ThaID RP)

> **สถานะค่าเริ่มต้น: `IDENTITY_VERIFICATION_MODE = 'disabled'` (Fail-Closed)**
> ระบบรองรับการสลับผู้ให้บริการยืนยันตัวตนจริงแบบ Multi-Provider ผ่านตัวแปรสภาพแวดล้อม ได้แก่ **Didit v3** (ผู้ให้บริการหลักแบบ Hosted Flow), **iApp Technology v3** (ผู้ให้บริการสำรองในไทยแบบ Embedded OCR + Passive Liveness + Face Match), และ **DOPA ThaID RP** (แผนระยะยาวแบบ OIDC + PKCE) โดยยังคงหลักการไม่สร้างผลสำเร็จปลอมเมื่อยังไม่ได้ตั้งค่าคีย์จริง ดูขั้นตอนการเปิดใช้งานจริงได้ที่ [ekyc-setup-and-handoff.md](./ekyc-setup-and-handoff.md)

---

## 1. เปรียบเทียบผู้ให้บริการในสถาปัตยกรรม Multi-Provider

| ผู้ให้บริการ | โหมด (`IDENTITY_VERIFICATION_MODE`) | รูปแบบ UX | กลไกตรวจสอบ | จุดเด่นและข้อควรพิจารณา |
|---|---|---|---|---|
| **Didit v3** *(หลัก)* | `didit` | Hosted Web Flow + Redirect กลับ `/kyc` | ID Verification + Liveness + Face Match + Webhook `X-Signature-V2` + Server Sync | เริ่มใช้งานได้เร็ว มีแพ็กเกจเริ่มต้นสำหรับนักพัฒนา/นักศึกษา ไม่ต้องส่งภาพบัตรผ่านเซิร์ฟเวอร์ตอบดีโดยตรง |
| **iApp Technology v3** *(สำรองในไทย)* | `iapp` | Embedded 3-Step Wizard ในหน้า `/kyc` | Thai ID OCR (Front) + Passive Liveness + 1:1 Face Verification | เชี่ยวชาญบัตรประชาชนไทย (พ.ศ./ค.ศ.) คิดค่าบริการตามเครดิตต่อครั้ง ประมวลผลในหน่วยความจำแล้วลบทันที |
| **DOPA ThaID (RP)** *(ระยะยาว)* | `thaid_rp` | OIDC Authorization Code + PKCE (`S256`) | ยืนยันผ่านแอป ThaID ของกรมการปกครองโดยตรง | น่าเชื่อถือสูงสุดในไทย แต่ต้องยื่นขอสิทธิ์ Relying Party (RP) และผ่านขั้นตอน UAT/Security Review กับ DOPA |
| **ปิดชั่วคราว** *(ค่าเริ่มต้น)* | `disabled` | ปิดการสร้างเซสชัน (`503`) | Fail-closed | ป้องกันการสร้างสถานะยืนยันปลอมในสภาพแวดล้อมที่ยังไม่มีคีย์จริง |

---

## 2. หลักเกณฑ์อายุและการคุ้มครองข้อมูลส่วนบุคคล (PDPA Data Minimization)

1. **เกณฑ์อายุขั้นต่ำ 20 ปีบริบูรณ์ (บรรลุนิติภาวะตาม ป.พ.พ. มาตรา 19):**
   - ทุกผู้ให้บริการต้องคืนวันเกิดที่ตรวจสอบแล้ว (รองรับทั้ง ค.ศ. และแปลง พ.ศ. → ค.ศ. สำหรับบัตรไทย) เพื่อคำนวณอายุในหน่วยความจำ
   - ผู้ที่มีอายุต่ำกว่า 20 ปีบริบูรณ์จะถูกปฏิเสธด้วยรหัสเหตุผล `age_below_minimum`
2. **การป้องกันบัญชีซ้ำข้ามบัญชี (Cross-Account Duplicate Prevention):**
   - คำนวณ `duplicate_signal_hash = HMAC-SHA256(IDENTITY_HASH_PEPPER, 'pid:' + normalized13DigitId)` และ `provider_reference_hash = HMAC-SHA256(IDENTITY_HASH_PEPPER, provider + ':' + providerSessionOrSubject)`
   - ตรวจสอบกับ `identity_vault.user_identities` (ผ่าน `service_role` เท่านั้น) ก่อนอนุมัติ หากพบบัญชีอื่นที่ยืนยันแล้วมีแฮชตรงกันจะปฏิเสธด้วย `duplicate_identity_detected` และบันทึก `audit_logs` แบบไม่มี PII
3. **การไม่จัดเก็บข้อมูลดิบ:**
   - **ห้ามจัดเก็บ** เลขบัตรประชาชน 13 หลักดิบ, วันเดือนปีเกิดเต็ม, เลขหลังบัตร (Laser Code), รูปถ่ายบัตรประชาชน หรือรูปเซลฟี่ ในฐานข้อมูล Storage หรือ Log
   - สำหรับโหมด `iapp` บัฟเฟอร์ภาพในหน่วยความจำจะถูกเคลียร์เป็นศูนย์ (`fill(0)`) ทันทีในบล็อก `finally`
4. **Strict KYC Gate ก่อนเริ่มทำแบบสอบถาม:**
   - `evaluateSurveyKycGate()` ใน `src/modules/identity/gate.ts` บังคับให้ผู้ใช้ต้องมีสถานะยืนยันตัวตนจริง (`status === 'verified'`, ไม่หมดอายุ, และมาจากผู้ให้บริการจริง) ก่อนเริ่มทำแบบสอบถามเมื่อเปิดใช้ eKYC หรือเมื่อตั้ง `REQUIRE_KYC_FOR_SURVEYS=true`

---

## 3. แผนภาพการทำงาน (Multi-Provider Sequence Diagram)

```mermaid
sequenceDiagram
    autonumber
    actor User as ผู้ใช้งาน (TobDee)
    participant KYC as หน้า /kyc และ Strict Gate
    participant API as Identity API (/api/v1/identity/*)
    participant Svc as Shared Identity Service (data-minimization + gate)
    participant Vault as identity_vault + identity_verifications
    participant Provider as Didit v3 / iApp v3 / ThaID RP

    User->>KYC: เปิดหน้า /kyc และเริ่มยืนยันตัวตน
    alt โหมด Didit v3 (Hosted Flow)
        KYC->>API: POST /api/v1/identity/sessions
        API->>Provider: POST /v3/session/ (workflow_id, vendor_data, callback)
        Provider-->>API: session_id + hosted url
        API->>Vault: บันทึกสถานะ pending (provider_ref = session_id)
        API-->>KYC: 201 { mode: 'didit', authorizationUrl }
        User->>Provider: ยืนยันบัตรประชาชน + Liveness + Face Match
        Provider-->>API: POST /api/v1/identity/webhooks/didit (X-Signature-V2 + X-Timestamp)
        KYC->>API: GET /api/v1/identity/status?sync=1 (หลังกลับจาก Didit)
        API->>Provider: GET /v3/session/{session_id}/decision/
    else โหมด iApp v3 (Embedded Flow)
        User->>KYC: ถ่าย/อัปโหลดหน้าบัตรประชาชน + ถ่ายเซลฟี่
        KYC->>API: POST /api/v1/identity/iapp/verify (multipart/form-data)
        API->>Provider: Thai ID OCR + Passive Liveness + Face Verification (in-memory)
        Provider-->>API: ผล OCR, Liveness, Face Match
    end
    API->>Svc: finalizeIdentityVerification() — ตรวจอายุ 20 ปีขึ้นไป + HMAC-SHA256 + กันบัญชีซ้ำ
    Svc->>Vault: บันทึกเฉพาะ hash และสถานะ (ทิ้งเลขบัตร/วันเกิด/ภาพทันที)
    Vault-->>KYC: อัปเดตสถานะยืนยันตัวตนจริงและปลดล็อกการตอบแบบสอบถาม
```

---

## 4. โครงสร้างโมดูลที่แยกส่วนอิสระ (Decoupled Architecture)

- `src/modules/identity/readiness.ts` — ตรวจสอบโหมดและความพร้อมของคีย์ (`disabled`, `didit`, `iapp`, `thaid_rp`, `ekyc_vendor`)
- `src/modules/identity/data-minimization.ts` — PKCE (`S256`), ตรวจ Checksum เลขบัตรไทย 13 หลัก (Modulus-11), แปลงวันเกิด พ.ศ. → ค.ศ., ตรวจเกณฑ์อายุ 20 ปีขึ้นไป และคำนวณ HMAC-SHA256
- `src/modules/identity/didit.ts` — อะแดปเตอร์ Didit v3 (สร้างเซสชัน, ดึง decision, ตรวจลายเซ็น `X-Signature-V2` Canonical JSON + `X-Timestamp` <= 300 วินาที)
- `src/modules/identity/iapp.ts` — อะแดปเตอร์ iApp v3 (ตรวจ MIME/Magic Bytes/ขนาด <= 5 MB, เรียก OCR + Passive Liveness + Face Match ในหน่วยความจำ)
- `src/modules/identity/thaid-rp.ts` — ตัวสร้าง OIDC Authorization URL + PKCE และตัวอ่าน callback ของ ThaID RP
- `src/modules/identity/service.ts` — บริการกลางบันทึกเซสชัน, ทำ Data Minimization, กันบัญชีซ้ำข้ามบัญชี, ซิงก์ผล Didit, และอ่านสถานะจริง
- `src/modules/identity/gate.ts` — `evaluateSurveyKycGate()` สำหรับบังคับ KYC ก่อนเริ่มทำแบบสอบถาม
- `src/app/api/v1/identity/*` — endpoints แยกอิสระ (`sessions`, `status`, `callback`, `webhooks/didit`, `iapp/verify`)

---

## 5. แผนขออนุญาตเป็น RP กับกรมการปกครอง (DOPA) สำหรับระยะยาว

หากภายหลังต้องการยกระดับไปเชื่อมต่อ **ThaID RP** โดยตรงกับกรมการปกครอง ควรตรวจสอบประเด็นต่อไปนี้ก่อนเปิด `THAID_RP_APPROVED=true`:

1. **คุณสมบัติผู้ยื่นขอ (นักศึกษา/มหาวิทยาลัย vs นิติบุคคล):** ยืนยันสิทธิ์การยื่นในนามสถาบันการศึกษา/ศูนย์วิจัย หรือต้องจดนิติบุคคลก่อนให้บริการเชิงพาณิชย์
2. **ค่าใช้จ่ายและระยะเวลาอนุมัติ:** สอบถามค่าแรกเข้า ค่ารายปี ค่าต่อธุรกรรม และระยะเวลาผ่าน UAT / Security Checklist
3. **Scopes ขั้นต่ำ (PDPA):** ขอเฉพาะ `openid`, `pid` (เพื่อคำนวณ `duplicate_signal_hash` แล้วทิ้งทันที) และ `birthdate` (เพื่อตรวจเกณฑ์อายุ 20 ปีบริบูรณ์ขึ้นไป แล้วทิ้งทันที) โดยไม่ขอที่อยู่ เลขหลังบัตร ศาสนา หรือรูปถ่าย
