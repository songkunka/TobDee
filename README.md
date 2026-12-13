# TobDee (ตอบดี) — Phase 0–1 Platform

แพลตฟอร์มวิจัยและแบบสอบถามออนไลน์บน **Next.js (App Router) + TypeScript + Tailwind CSS + Supabase (PostgreSQL + Auth + RLS)** พัฒนาตามสถาปัตยกรรมใน `tobdee_phase_0_1_master_blueprint.md`

## โครงสร้างหลัก
- `src/app/(public)/` — Landing Page (SSR), Terms (`/terms`), Privacy Notice (`/privacy`)
- `src/app/(auth)/` — Login (`/login`), Register (`/register`), Role Selection (`/choose-role`)
- `src/app/respondent/` — พื้นที่ทำงานผู้ตอบแบบสอบถาม (`/respondent`, `/respondent/profile`)
- `src/app/researcher/` — พื้นที่ทำงานนักวิจัย (`/researcher`)
- `src/app/admin/` — พื้นที่ Back Office แบบ Least Privilege (`/admin`)
- `src/app/api/` — Health Check (`/api/health`) และ User Context (`/api/me`)
- `supabase/migrations/202612130001_phase1_core.sql` — Schema Phase 1, Indexes และ Row Level Security (RLS)
- `public/brand/` — ไฟล์โลโก้ `tobdee-lockup.png`, `tobdee-symbol.png`, `tobdee-mark.png`

## การติดตั้งและรันในเครื่อง (Local Setup)
1. ติดตั้ง Dependencies:
   ```bash
   npm install
   ```
2. คัดลอก `.env.example` เป็น `.env.local` แล้วกรอกค่า Supabase Project ของคุณ:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY` (สำหรับบันทึก `audit_logs` ฝั่ง Server)
3. รัน Migration `supabase/migrations/202612130001_phase1_core.sql` บน Supabase (ผ่าน Supabase CLI `supabase db push` หรือ SQL Editor)
4. รันเซิร์ฟเวอร์พัฒนา:
   ```bash
   npm run dev
   ```

## คำสั่งตรวจสอบคุณภาพ (Verification)
```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
```
