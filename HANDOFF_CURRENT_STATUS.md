# TOBDEE (ตอบดี) — Development Handoff & Current Status

> **วัตถุประสงค์ของเอกสาร:** สรุปทุกอย่างที่พัฒนาไปแล้วในโปรเจกต์ **ตอบดี (TobDee)** พร้อมคำสั่งติดตั้ง รัน ทดสอบ และจุดที่ยังต้องทำต่อ เพื่อให้เครื่องใหม่หรือทีมพัฒนาอีกเครื่องสามารถรับช่วงต่อได้ทันที

---

## 1. เอกสารอ้างอิงหลักในโฟลเดอร์นี้

1. [TOBDEE_PRODUCT_ENGINEERING_HANDOFF.md](./TOBDEE_PRODUCT_ENGINEERING_HANDOFF.md) — Product brief, business model, safety/ethics constraints และข้อกำหนดหลัก
2. [TOBDEE_FASTWORK_INSPIRED_PROFILE_DESIGN_BRIEF.md](./TOBDEE_FASTWORK_INSPIRED_PROFILE_DESIGN_BRIEF.md) — Design direction **เฉพาะ** หน้า Registration, Onboarding และ Profile เท่านั้น
3. [HANDOFF_CURRENT_STATUS.md](./HANDOFF_CURRENT_STATUS.md) — เอกสารสรุปสถานะปัจจุบัน (ไฟล์นี้)

---

## 2. การตัดสินใจด้าน Architecture & Business Rules ที่อนุมัติแล้ว

- **Tech Stack:** Next.js 15 (App Router), TypeScript, Tailwind CSS v4, Zod, Supabase (PostgreSQL, Auth, Private Storage), Vitest, ESLint, Vercel (เน้น Free Tier / low-cost)
- **Brand & Language:** `ตอบดี (TobDee)`, MVP ภาษาไทยเป็นหลัก พร้อมโครงสร้าง error codes (`messageKey`) รองรับ i18n (`th` / `en`) ในอนาคต
- **Closed Beta Policy (ทางเลือก B):** **ทุกโครงการ** (ทั้งโครงการแรกและโครงการถัดไป) ต้องผ่าน `ADMIN_REVIEW` ก่อน Publish (ตั้งค่าใน `system_configs.require_admin_review_all_projects = true`)
- **Platform Fee (ทางเลือก A):** คิดค่าบริการแพลตฟอร์ม **บวกเพิ่ม** จาก Reward ของผู้ตอบ ด้วย basis points ใน `system_configs` (ไม่ hard-code)
  - ตัวอย่างค่าทดลอง: Reward `20.00 THB` (`2000` satang) + Fee `35%` (`3500 bps` = `700` satang) = Researcher จ่ายรวม `27.00 THB` (`2700` satang)
- **Timeouts / Windows (ตั้งค่าใน `system_configs`):**
  - Quota Reservation: `30` นาที (คืน slot อัตโนมัติแบบกันคืนซ้ำด้วย `reservation_released_at IS NULL` + `FOR UPDATE SKIP LOCKED`)
  - Quality Review Window: `48` ชั่วโมงหลังส่งคำตอบ
  - Appeal Window: `72` ชั่วโมง **เริ่มนับเมื่อแจ้งผลปฏิเสธให้ Respondent ทราบแล้ว** (`rejected_notified_at`)
- **Researcher Flag-Only:** Researcher ส่ง `quality_flag` ตาม `reason_code` ได้เท่านั้น **ไม่มีสิทธิ์ Reject หรือยึด Reward เอง**; เงินสำรองคืนเข้า `project_available` เฉพาะเมื่อถึง `REJECTED_FINAL` เท่านั้น
- **Duplicate Response:** ป้องกันระดับ **Logical `survey_id`** (ข้าม version) ด้วย `uq_single_survey_response` และรองรับ multi-round survey เมื่อเปิด `allow_multiple_responses = true`
- **Age & Identity (MVP Mock):** อายุ 18+ ใช้ `age_verification_source = 'self_declared'` (`isAgeVerifiedByKyc = false`), ไม่เก็บเลขบัตรประชาชนหรือรูปบัตรจริง, `identity_vault` ถูก `REVOKE ALL` จาก `PUBLIC, anon, authenticated` ระดับ PostgreSQL
- **Ethics Gate:** AI เป็น advisory เท่านั้น (`is_ethics_approval = false`, `can_decide_ethics = false`); เงื่อนไข EC/IRB และเอกสารมาจาก `ethics_policies` + การตรวจโดยมนุษย์
- **PDPA Right to Erasure:** แยก 3 ชั้น (Identity Data / Research Responses `pseudonymized` vs `anonymized` ถาวร / Financial Ledger เก็บเท่าที่จำเป็นตามกำหนดเวลา) พร้อม **Pre-Erasure Gate** (`PENDING_OBLIGATIONS` หากมี Reward/Appeal/Withdrawal ค้าง)
- **กฎเหล็กด้าน UI/UX:** ห้ามสร้างหน้า Homepage, Survey Browsing, Survey Builder, Researcher Dashboard หรือ Admin Console โดยพลการจนกว่าจะได้รับ Design Reference เพิ่มเติม

---

## 3. สิ่งที่สร้างเสร็จแล้วทั้งหมด (Inventory)

### 3.1 Supabase PostgreSQL Migrations (`supabase/migrations/`)
ให้รันตามลำดับเลขไฟล์ 1 → 5 ใน Supabase SQL Editor หรือ Supabase CLI:

1. [`20261213000001_step1_foundation.sql`](./supabase/migrations/20261213000001_step1_foundation.sql)
   - Schema `identity_vault` (`user_identities`, `payout_accounts`) พร้อม `REVOKE ALL` และ RLS `deny_all`
   - ตาราง `user_roles`, `respondent_profiles`, `researcher_profiles`, `system_configs`, `ethics_policies`, `audit_logs` (append-only trigger), `erasure_requests`
   - Seed ค่าเริ่มต้นของ `system_configs` และ `ethics_policies`
2. [`20261213000002_step4_researcher_core.sql`](./supabase/migrations/20261213000002_step4_researcher_core.sql)
   - ตาราง `research_projects`, `surveys`, `survey_versions`, `survey_sections`, `questions`, `question_options`, `target_criteria`, `quotas`, `participant_consents`, `survey_responses`
   - Unique index `uq_single_survey_response` ระดับ `survey_id`
   - Atomic RPCs: `reserve_quota_slot()` และ `release_expired_quota_reservations()`
3. [`20261213000003_step5_ai_ethics_gate.sql`](./supabase/migrations/20261213000003_step5_ai_ethics_gate.sql)
   - ตาราง `ai_reviews` (CHECK `is_ethics_approval = false` และ `can_decide_ethics = false`), `ai_review_decisions`, `ethics_assessments`, `ethics_documents`, `ethics_reviews`, `admin_project_reviews`
4. [`20261213000004_step6_quality_appeals.sql`](./supabase/migrations/20261213000004_step6_quality_appeals.sql)
   - ตาราง `response_answers`, `quality_flags`, `appeals` (`UNIQUE(response_id)`)
5. [`20261213000005_step7_ledger_and_pdpa.sql`](./supabase/migrations/20261213000005_step7_ledger_and_pdpa.sql)
   - ตาราง `ledger_accounts`, `ledger_transactions` (`idempotency_key UNIQUE`), `ledger_entries` (append-only trigger), `project_wallets`, `payment_transactions`, `withdrawal_requests`
   - Atomic RPCs: `post_double_entry_tx()` และ `execute_pdpa_erasure()`

*(ทุกตารางในทุก migration เปิด RLS ไว้ทั้งหมดแล้ว)*

### 3.2 Frontend UI Pages (`src/app/` & `src/components/profile-ui/`)
จำกัดขอบเขตเฉพาะ Registration, Onboarding และ Profile ตาม Design Brief (โทน Neutral `#F7F7F7`/`#FFFFFF`/`#171717` + Accent `#176B60`, รองรับ Preview Mode เมื่อยังไม่ต่อ Supabase):
- `/` (`src/app/page.tsx`) — หน้าลิงก์ชั่วคราว (ยังไม่ได้ออกแบบ Homepage จริง)
- `/register` (`src/app/register/page.tsx`) — Registration R1–R4 + เลือกบทบาทได้ทั้งคู่
- `/onboarding/respondent` (`src/app/onboarding/respondent/page.tsx`) — Onboarding P1–P9 (ทีละ 1 คำถาม, chip selection + search, self-declared 18+, auto-save)
- `/onboarding/researcher` (`src/app/onboarding/researcher/page.tsx`) — Researcher Profile Setup (`unverified` institution)
- `/profile/respondent` (`src/app/profile/respondent/page.tsx`) — โปรไฟล์ส่วนตัว, Sandbox balance, completion checklist, ปุ่มยื่น PDPA erasure
- `/profile/researcher` (`src/app/profile/researcher/page.tsx`) — โปรไฟล์ผู้วิจัย, สถานะ `Unverified`, รายการโครงการ
- Shared components: `ChipSelect.tsx`, `OnboardingShell.tsx`, `ProfileShell.tsx`, `StatusBadge.tsx`

### 3.3 Backend API Route Handlers (`src/app/api/v1/`)
มีทั้งหมด **27 API route files**:
- **System / Auth / Profile:**
  - `GET /api/v1/health`
  - `GET /api/v1/me`
  - `POST /api/v1/me/roles`
  - `GET / PATCH /api/v1/respondent/profile`
  - `GET / PATCH /api/v1/researcher/profile`
  - `POST /api/v1/identity/sessions` (Mock)
  - `GET / POST /api/v1/privacy/erasure-requests` (เชื่อม Pre-Erasure Gate แล้ว)
- **Researcher:**
  - `GET / POST /api/v1/researcher/projects`
  - `GET / PATCH /api/v1/researcher/projects/[id]`
  - `PUT /api/v1/researcher/projects/[id]/survey`
  - `PUT /api/v1/researcher/projects/[id]/targeting`
  - `POST /api/v1/researcher/projects/[id]/ai-review`
  - `POST /api/v1/researcher/projects/[id]/ethics-docs/upload-url`
  - `GET / POST /api/v1/researcher/projects/[id]/ethics-docs`
  - `POST /api/v1/researcher/projects/[id]/publish` (6-rule Publish Gate + `PROJECT_RESERVE`)
  - `GET /api/v1/researcher/projects/[id]/wallet`
  - `POST /api/v1/researcher/projects/[id]/topup` (`Idempotency-Key` + Sandbox)
  - `POST /api/v1/researcher/responses/[id]/flag` (Flag-only)
- **Respondent:**
  - `GET /api/v1/respondent/surveys`
  - `POST /api/v1/respondent/surveys/[id]/start` (18+ + dedup `survey_id` + atomic quota reserve)
  - `POST /api/v1/respondent/responses/[id]/submit` (consent + answers → `PENDING_REVIEW`)
  - `POST /api/v1/respondent/responses/[id]/appeal` (72h window check)
  - `GET /api/v1/respondent/wallet`
  - `POST /api/v1/respondent/withdrawals` (`Idempotency-Key` + Sandbox)
- **Admin:**
  - `POST /api/v1/admin/projects/[id]/decision`
  - `GET /api/v1/admin/ethics-docs/[docId]/view-url` (Signed URL + audit log)
  - `POST /api/v1/admin/responses/[id]/decision` (`REWARD_SETTLED` / `REJECTED_APPEALABLE` + notify / `RESERVE_RELEASED`)

### 3.4 Domain Modules (`src/modules/`), Libs (`src/lib/`) & Providers (`src/providers/`)
- `src/modules/config/pricing.ts` — สูตร Choice A (integer satang + basis points)
- `src/modules/audit/service.ts` — append-only audit logger + redaction
- `src/modules/profiles/` — schemas (`.strict()`), options, age/completion calculators
- `src/modules/projects/lifecycle.ts` — State machine (Closed Beta Admin Review)
- `src/modules/surveys/` — schemas & `evaluateLogicalSurveyDedup()`
- `src/modules/ethics/gate.ts` — `evaluatePublishGate()` 6 ข้อ
- `src/modules/quality/lifecycle.ts` — Review window, Appeal window, flag-only rules
- `src/modules/ledger/service.ts` — Double-entry builders & `postLedgerTransaction()`
- `src/modules/privacy/erasure.ts` — `evaluatePreErasureGate()`
- `src/lib/security/` — `rbac.ts`, `pii.ts`
- `src/providers/` — Interfaces + Mock/Sandbox implementations สำหรับ `ai`, `identity`, `payment`, `storage` (+ `SupabaseStorageProvider`), `notification`

### 3.5 Automated Tests (`tests/`)
ผลรันล่าสุดก่อนส่งต่อ: **`npm test` ผ่าน 10/10 ไฟล์ (49/49 tests)**, `typecheck` ผ่าน, `lint` ผ่าน, `next build` ผ่าน (33 routes):
- `tests/identity-vault-migration.test.ts` (4 tests)
- `tests/pricing.test.ts` (4 tests)
- `tests/rbac.test.ts` (3 tests)
- `tests/pii-audit.test.ts` (2 tests)
- `tests/providers.test.ts` (7 tests)
- `tests/profiles.test.ts` (4 tests)
- `tests/researcher-core.test.ts` (9 tests)
- `tests/ethics-gate.test.ts` (5 tests)
- `tests/quality-appeals.test.ts` (5 tests)
- `tests/ledger-and-pdpa.test.ts` (6 tests)

---

## 4. วิธีติดตั้งและรันบนเครื่องใหม่

1. **ติดตั้ง dependencies** (แนะนำ Node.js 22+ / ปัจจุบันพัฒนาบน Node `v24.22.1`):
   ```bash
   npm install
   ```
2. **ตรวจสอบชุดทดสอบทันที (ไม่ต้องใช้ Supabase):**
   ```bash
   npm run typecheck
   npm test
   npm run lint
   npm run build
   ```
3. **เปิดโหมดพัฒนา (Preview UI ได้เลย):**
   ```bash
   npm run dev
   ```
4. **เชื่อมต่อ Supabase Free Tier (เมื่อพร้อมทดสอบ DB จริง):**
   - คัดลอก `.env.example` เป็น `.env.local` และใส่ค่า `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`
   - สร้าง Private Storage Bucket ชื่อ `ethics-docs` (Public = OFF)
   - รันไฟล์ SQL ใน `supabase/migrations/` ทั้ง 5 ไฟล์ตามลำดับ `000001` → `000005`

---

## 5. สิ่งที่ยังขาด / ต้องทำต่อ (Next Tasks)

1. **Backend Endpoints ที่ยังไม่ได้สร้าง (Step 8):**
   - `GET /api/v1/respondent/surveys/[id]` (ดึงคำถามของแบบสอบถามมาแสดงตอนทำ)
   - `GET /api/v1/respondent/responses` (ประวัติคำตอบและสถานะอุทธรณ์)
   - การกรอง `target_criteria` เทียบกับโปรไฟล์ผู้ตอบใน `GET /api/v1/respondent/surveys`
   - `GET /api/v1/researcher/projects/[id]/results` (สรุปผล + de-identified export + small-cell `n < 5` guard)
   - `POST /api/v1/researcher/ai-reviews/[id]/decisions` (`accept` / `dismiss` / `edit`)
   - Admin endpoints: `GET /api/v1/admin/queues`, `GET/PUT /api/v1/admin/configs`, `GET /api/v1/admin/audit-logs`, และ endpoint สำหรับ Admin สั่งรัน `execute_pdpa_erasure()`
   - **Scheduled / Sweep Jobs:** Auto-approve & settle หลังพ้น `quality_review_window_hours` (48 ชม.) ที่ไม่มี flag และ auto-finalize `REJECTED_FINAL` + คืน reserve หลังพ้น `appeal_window_hours` (72 ชม.)
2. **Live Integration & Security Verification บน Supabase จริง:**
   - ทดสอบยิงด้วย JWT ของ `researcher` ไปยัง `identity_vault.*` เพื่อยืนยัน `403 / permission denied`
   - ทดสอบ concurrency ของ `reserve_quota_slot()` และ `post_double_entry_tx()` บน PostgreSQL จริง
3. **UI Pages ที่รอ Design Reference จากเจ้าของโปรเจกต์:**
   - Homepage, How it works / Pricing / Safety / Policies, Survey Browsing & Taking Flow, Survey Builder, Researcher Dashboard และ Admin Console
4. **Live Providers (หลัง Closed Beta / Pilot):**
   - สลับจาก Mock/Sandbox ไปเป็น Live AI API, ThaID/NDID/e-KYC, Payment Gateway และ Email/SMS OTP ตามลำดับ
