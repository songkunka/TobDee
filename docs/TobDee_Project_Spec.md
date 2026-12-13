# TobDee (ตอบดี) — Project Specification (Phase 0–1)

เอกสารนี้อ้างอิงจาก `tobdee_phase_0_1_master_blueprint.md` เพื่อกำหนดขอบเขตสถาปัตยกรรมและหลักการของระบบจริง:

## 1. ขอบเขต Phase 0–1
- **Phase 0 (Foundation & Brand CI):** Next.js App Router, TypeScript, Tailwind CSS, แยกโลโก้ PNG จากต้นแบบมาเก็บใน `public/brand/`, Brand CI Tokens (`#f37321`, `#bd4509`, `#00247d`, `#132e65`, `#fdf7f0`), Health endpoint (`/api/health`), และ Landing Page แบบ SSR
- **Phase 1 (Auth, Multi-Role, Profile & RLS):** Supabase Auth จริง (Register, Login, Logout, Email Verification), ยอมรับ Terms v1.0 และรับทราบ Privacy Policy v1.0 แยกกัน, ระบบหลายบทบาท (`respondent`, `researcher`, และ Back-Office Roles `admin`/`reviewer`/`finance_operator`), Row Level Security (RLS) ทุกตาราง, และ Dashboard จริงที่แสดงข้อมูลจาก PostgreSQL

## 2. นโยบายความจริงของข้อมูล (Strict Truthfulness Policy)
- ไม่มีตัวเลขผู้ใช้งาน รายได้ หรือแบบสอบถามปลอมบน Landing Page หรือ Dashboard
- ไม่จำลองสถานะสำเร็จสำหรับ ThaID/e-KYC, การชำระเงิน, หรือการรับรอง EC/IRB
- แสดง Env Banner ชัดเจนเมื่อทำงานใน `local` หรือ `sandbox`
- แยก Environment และบังคับ Production Guard (`src/lib/env.ts`) ห้ามเปิด `sandbox` provider บน `production`
