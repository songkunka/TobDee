# TobDee (ตอบดี) — Technical Blueprint & Phase 0–1 Starter Guide

เอกสารฉบับนี้รวบรวมผลการวิเคราะห์ต้นแบบ สถาปัตยกรรมระบบ โครงสร้างโฟลเดอร์ Database Schema (PostgreSQL + RLS) แผนการพัฒนาแบบแบ่งเฟส และชุดโค้ดเริ่มต้นสำหรับ **Phase 0–1** เพื่อใช้เป็นบริบท (Context) สำหรับขึ้นระบบจริงบน **Next.js (App Router) + TypeScript + Tailwind CSS + Supabase**

---

## 1. การวิเคราะห์ไฟล์ต้นแบบ (Audit & Gap Analysis)

การเปลี่ยนต้นแบบ (`TobDee_Website_V3_CI.html`) เป็นแพลตฟอร์มจริงต้องแยกส่วน UI/Brand CI ที่ต้องรักษาไว้ ออกจากส่วนที่ต้องรื้อสร้างใหม่ฝั่ง Server:

### Brand CI & Design Tokens ที่ต้องคงไว้
* **สีหลัก (Brand Colors):**
  * Brand Orange: `#F37321` (สำหรับ Accent/Highlight) และ `#BD4509` (สำหรับปุ่ม Primary/ตัวอักษรเพื่อค่า Contrast ที่ผ่านเกณฑ์การอ่าน)
  * Brand Navy: `#00247D` และ Ink: `#132E65`
  * Brand Cream: `#FDF7F0` (พื้นหลังหลัก) และ Surface: `#FFFFFF`
  * Tint Colors: Peach Tint (`#FFEAD8`) และ Blue Tint (`#E7EDF9`)
* **โลโก้ (Brand Assets):**
  * โลโก้ตอบดีแบบ Lockup (`tobdee-lockup.png`) สำหรับ Navbar/Footer และแบบ Symbol (`tobdee-symbol.png`) สำหรับหน้า Auth
  * **ข้อบังคับ:** แยกไฟล์ภาพออกจาก Base64 ใน HTML เดิมมาเก็บเป็นไฟล์จริงใน `public/brand/` เพื่อลดขนาดหน้าเว็บและทำ Caching
* **Responsive Design:**
  * รองรับ Desktop (`> 900px`), Tablet (`<= 900px`) และ Mobile (`<= 600px`) โดยเปลี่ยน Sidebar ด้านซ้ายเป็นแถบเลื่อนแนวนอนบนมือถือ

### ช่องว่างทางเทคนิคที่ต้องรื้อสร้างใหม่ (Mock → Real System)
* เปลี่ยน Hash Navigation (`#home`, `#login`, `#respond` ฯลฯ) เป็นเส้นทางจริงของเว็บแอป (SSR + App Router) เพื่อให้ Landing Page แสดงผลทันทีไม่หน้าขาว
* แทนที่ระบบ Login จำลองและข้อมูล Hard-coded (เช่น ยอดเงิน 15 บาท, ราคา 20 บาท/คำตอบในหน่วยความจำ, งานวิจัยตัวอย่าง) ด้วย Authentication จริง, PostgreSQL และ Server-side Validation
* แยกพื้นที่ทำงาน (Workspace) ระหว่างฝั่งผู้ตอบ (`/respondent`), ฝั่งนักวิจัย (`/researcher`) และเพิ่มส่วนผู้ดูแลระบบ (`/admin`) โดยบัญชีเดียวสามารถถือหลาย Role และสลับพื้นที่ทำงานได้
* **Strict Truthfulness Policy:** ห้ามแสดงสถิติผู้ใช้งานหรือรายได้บน Landing Page ที่ยังไม่มีหลักฐานจริง และห้ามจำลองสถานะสำเร็จสำหรับ ThaID, Payment/Payout หรือการรับรองจริยธรรม (EC/IRB)

---

## 2. Software Architecture & Environment Isolation

ใช้ **Next.js (App Router) + TypeScript + Tailwind CSS + Supabase (PostgreSQL, Auth, Private Storage)** ร่วมกับ **Zod** สำหรับ Schema Validation

```mermaid
flowchart LR
    Browser["Browser (Desktop / Mobile)"] --> NextApp["Next.js App Router (SSR + Server Actions + Route Handlers)"]
    NextApp --> Middleware["Auth & Role Middleware"]
    NextApp --> Services["Domain Services (Validation, Authorization, State Machine)"]
    Services --> DB[("Supabase PostgreSQL + RLS")]
    Services --> Storage["Supabase Private Storage (Ethics Docs)"]
    Services --> AI["AI Adapter (Disabled / Sandbox / Live)"]
    Services --> KYC["Identity Adapter (Not Configured / Sandbox / ThaID)"]
    Services --> Pay["Payment Adapter (Not Configured / Sandbox / Live)"]
```

### กติกาการแยก Environment และ Provider Guard
บังคับใช้ตัวแปร `APP_ENV` และสถานะ Provider ฝั่ง Server เท่านั้น เพื่อป้องกันข้อมูลทดสอบปะปนกับข้อมูลจริงและการเปิดจ่ายเงินโดยไม่ตั้งใจ:

| Environment | ฐานข้อมูล / Credentials | ข้อมูล Seed / Demo | Provider (ThaID / Payment / AI) | การแสดงผลบน UI |
|---|---|---|---|---|
| `local` | Local Postgres / Local Supabase | อนุญาตให้รัน `db/seed` พร้อม flag `is_demo = true` | ค่าเริ่มต้นเป็น `not_configured` หรือ `sandbox` | แสดงแถบแจ้งเตือน `LOCAL / SANDBOX` ชัดเจน |
| `sandbox` / `demo` | Staging DB แยกต่างหาก | แยกตาราง/flag ชัดเจน ห้ามนำไปอ้างเป็นผลวิจัยจริง | ใช้ Sandbox Adapter แสดงสถานะ `Sandbox / Pending` ตามจริง | แสดงป้ายกำกับ `DEMO / SANDBOX` ห้ามทำธุรกรรมเงินจริง |
| `production` | Production DB & Secret Manager | ห้ามรัน Seed Demo และบล็อกการสร้างข้อมูลจำลอง | บังคับตรวจสอบ Config + Signature Verification หากไม่พร้อมให้คืนค่า `not_configured` และปิดปุ่มรับเงิน/เผยแพร่งานเงินจริง | ไม่มีข้อมูลสมมติ บังคับ Publish Gate เต็มรูปแบบ |

---

## 3. Project Structure

```text
tobdee/
├── docs/
│   ├── TobDee_Project_Spec.md
│   └── reference/
│       └── TobDee_Website_V3_CI.html     # เก็บต้นฉบับไว้เป็น Reference เท่านั้น
├── public/
│   └── brand/
│       ├── tobdee-lockup.png             # แยกจาก Base64 ใน HTML เดิม
│       └── tobdee-symbol.png
├── supabase/
│   ├── migrations/
│   │   └── 202612130001_phase1_core.sql  # Schema Phase 1 + RLS + Audit Logs
│   └── seed/
│       └── demo_seed.sql                 # รันเฉพาะ local/sandbox เท่านั้น
├── src/
│   ├── app/
│   │   ├── globals.css                   # Brand CI tokens & responsive utilities
│   │   ├── layout.tsx                    # Root layout + Thai font + Env banner
│   │   ├── (public)/
│   │   │   ├── page.tsx                  # Landing Page (SSR)
│   │   │   ├── terms/page.tsx
│   │   │   └── privacy/page.tsx
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx
│   │   │   ├── register/page.tsx
│   │   │   └── choose-role/page.tsx
│   │   ├── respondent/
│   │   │   ├── layout.tsx                # Sidebar + Appbar ฝั่งผู้ตอบ + Role Guard
│   │   │   ├── page.tsx                  # Respondent Dashboard (ข้อมูลจาก DB จริง)
│   │   │   └── profile/page.tsx          # โปรไฟล์ + สถานะ KYC ตามจริง
│   │   ├── researcher/
│   │   │   ├── layout.tsx                # Sidebar + Appbar ฝั่งนักวิจัย + Role Guard
│   │   │   └── page.tsx                  # Researcher Dashboard (ข้อมูลจาก DB จริง)
│   │   ├── admin/
│   │   │   └── layout.tsx                # เตรียมพื้นที่ Back Office + Least Privilege
│   │   └── api/
│   │       ├── health/route.ts
│   │       └── me/route.ts
│   ├── components/
│   │   ├── brand/                        # BrandLogo, EnvStatusBanner
│   │   ├── layout/                       # PublicNav, WorkspaceShell
│   │   └── ui/                           # Button, Card, StatusBadge
│   ├── features/
│   │   ├── auth/                         # actions.ts, schemas.ts, service.ts
│   │   ├── profile/                      # actions.ts, schemas.ts
│   │   └── identity/                     # adapter interface (not_configured / sandbox)
│   ├── lib/
│   │   ├── env.ts                        # Zod env validation + production guard
│   │   ├── supabase/
│   │   │   ├── client.ts
│   │   │   ├── server.ts
│   │   │   └── middleware.ts
│   │   └── audit.ts                      # Server-side audit logger
│   └── middleware.ts                     # Route protection ระดับ server
├── tests/
│   ├── unit/
│   └── e2e/
├── .env.example
└── README.md
```

---

## 4. Database Schema (Phase 0–1 Migration)

ตารางฐานข้อมูลใช้ `UUID`, เก็บเวลาแบบ `TIMESTAMPTZ` (UTC แล้วแปลงแสดงผลเป็น `Asia/Bangkok` ในชั้น UI) และเปิด **Row Level Security (RLS)** ทุกตารางเพื่อป้องกัน IDOR ตั้งแต่ระดับฐานข้อมูล

```sql
-- supabase/migrations/202612130001_phase1_core.sql

-- 1. Enums ตาม State Machines
CREATE TYPE public.account_status AS ENUM ('active', 'suspended', 'closed');
CREATE TYPE public.app_role AS ENUM ('respondent', 'researcher', 'admin', 'reviewer', 'finance_operator');
CREATE TYPE public.identity_status AS ENUM ('unverified', 'pending', 'verified', 'failed', 'expired', 'manual_review');
CREATE TYPE public.attribute_source AS ENUM ('self_reported', 'kyc_provider', 'system');
CREATE TYPE public.attribute_verification_status AS ENUM ('unverified', 'verified', 'rejected');

-- 2. ตาราง users (ผูกกับ auth.users ของ Supabase Auth)
CREATE TABLE public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 2 AND 100),
  status public.account_status NOT NULL DEFAULT 'active',
  accepted_terms_version TEXT,
  accepted_terms_at TIMESTAMPTZ,
  acknowledged_privacy_version TEXT,
  acknowledged_privacy_at TIMESTAMPTZ,
  marketing_opt_in BOOLEAN NOT NULL DEFAULT FALSE,
  is_demo_account BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. ตาราง user_roles (1 บัญชีมีได้หลายบทบาท แต่ห้ามซ้ำ)
CREATE TABLE public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL,
  granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, role)
);

-- 4. ตาราง respondent_profiles (ข้อมูลตั้งต้นสำหรับ Matching)
CREATE TABLE public.respondent_profiles (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  age_band TEXT CHECK (age_band IN ('18-24', '25-34', '35-44', '45-54', '55+')),
  gender TEXT,
  province TEXT,
  occupation TEXT,
  education TEXT,
  income_band TEXT,
  is_18_plus_declared BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. ตาราง profile_attributes (แยกแหล่งที่มาและสถานะการยืนยันของแต่ละคุณสมบัติ)
CREATE TABLE public.profile_attributes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  attribute_key TEXT NOT NULL,
  value_json JSONB NOT NULL,
  source public.attribute_source NOT NULL DEFAULT 'self_reported',
  verification_status public.attribute_verification_status NOT NULL DEFAULT 'unverified',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, attribute_key)
);

-- 6. ตาราง identity_verifications (เก็บเฉพาะสถานะและอ้างอิงจาก Provider ไม่เก็บเลขบัตร/ภาพบัตรดิบ)
CREATE TABLE public.identity_verifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL, -- เช่น 'not_configured', 'sandbox_mock', 'thaid'
  provider_ref TEXT,
  environment TEXT NOT NULL CHECK (environment IN ('local', 'sandbox', 'production')),
  status public.identity_status NOT NULL DEFAULT 'unverified',
  verified_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 7. ตาราง audit_logs (บันทึกการเปลี่ยนแปลงสำคัญแบบไม่เก็บ PII/Secret)
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  outcome TEXT NOT NULL CHECK (outcome IN ('success', 'denied', 'failed')),
  metadata_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indexes
CREATE INDEX idx_user_roles_user_id ON public.user_roles(user_id);
CREATE INDEX idx_identity_verifications_user_id ON public.identity_verifications(user_id);
CREATE INDEX idx_audit_logs_actor_created ON public.audit_logs(actor_id, created_at DESC);

-- Enable Row Level Security (RLS)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.respondent_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profile_attributes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.identity_verifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- RLS Policies: ผู้ใช้จัดการได้เฉพาะข้อมูลของตนเองเท่านั้น
CREATE POLICY "users_select_own" ON public.users
  FOR SELECT USING (auth.uid() = id);

CREATE POLICY "users_update_own" ON public.users
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id AND status = 'active');

CREATE POLICY "user_roles_select_own" ON public.user_roles
  FOR SELECT USING (auth.uid() = user_id);

-- อนุญาตให้ผู้ใช้เลือกเฉพาะบทบาท respondent หรือ researcher ด้วยตนเองได้ (ห้ามตั้งตัวเองเป็น admin/reviewer/finance)
CREATE POLICY "user_roles_insert_self_service" ON public.user_roles
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND role IN ('respondent', 'researcher')
  );

CREATE POLICY "respondent_profiles_own_all" ON public.respondent_profiles
  FOR ALL USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "profile_attributes_own_select" ON public.profile_attributes
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "profile_attributes_own_self_report" ON public.profile_attributes
  FOR INSERT WITH CHECK (
    auth.uid() = user_id
    AND source = 'self_reported'
    AND verification_status = 'unverified'
  );

CREATE POLICY "identity_verifications_select_own" ON public.identity_verifications
  FOR SELECT USING (auth.uid() = user_id);

-- หมายเหตุ: audit_logs และ identity_verifications write ทำผ่าน Server Service Role เท่านั้นเพื่อป้องกันการปลอมแปลงสถานะจากฝั่ง Client
```

---

## 5. Implementation Plan (ลำดับการพัฒนา)

| Phase | ขอบเขตงานหลัก | เกณฑ์ผ่านการทดสอบ (Exit Criteria) |
|---|---|---|
| **Phase 0** | Setup Next.js + TS + Tailwind, แยกไฟล์โลโก้จาก HTML เดิม, ตั้ง Brand CI tokens, `.env.example`, Health check, Landing Page (SSR) | เปิด `/` ได้ทั้ง Desktop/Mobile โดยไม่หน้าขาว สี/โลโก้ตรง Brand CI และไม่มีตัวเลขสถิติปลอม |
| **Phase 1** | Supabase Auth จริง (Register, Login, Logout, Email Verification), ยอมรับ Terms/Privacy แยกกัน, Role Selection, Migration + RLS, Respondent/Researcher Basic Dashboard & Profile | สมัคร-ล็อกอิน-รีเฟรชแล้วข้อมูลยังอยู่, สลับบทบาทได้, เข้าถึงข้ามบัญชีถูกปฏิเสธฝั่ง Server |
| **Phase 2** | Researcher Survey Builder (Projects, Immutable Survey Versions, Questions CRUD, Screening Flags, Draft Preview) | สร้าง/แก้ไข Draft เก็บลง DB จริง, Draft ไม่โผล่ฝั่งผู้ตอบ, ผู้วิจัยอื่นเข้าดู/แก้ไม่ได้ |
| **Phase 3** | AI Research Guardian Adapter (Structured JSON + Prompt Injection Guard), Ethics Document Private Upload, Admin Review Queue, Server-side Publish Gate | AI คืนข้อสังเกตโดยไม่แก้คำถามเอง, หาก AI ล้มเหลวคืน `unavailable`, Publish Gate บล็อกหากเอกสาร/การตรวจยังไม่ครบ |
| **Phase 4** | Smart Target Matching (Rule-based + Aggregate Count), Quota Reservation แบบ Transaction, Consent Version Logging, Atomic Submission | ผู้ตอบตรงเงื่อนไขเท่านั้นจึงเห็นงาน, กันตอบซ้ำ, Concurrent requests ไม่เกินโควตา, ไม่ Consent ส่งคำตอบไม่ได้ |
| **Phase 5** | Real-time Results Dashboard (คำนวณจาก DB), Safe CSV Export (กัน Formula Injection + Pseudonymous ID), Quality Flags + Appeal, Double-entry Reward Ledger (Sandbox) | กราฟตรง DB, ไม่มี PII หลุดใน CSV, อนุมัติซ้ำไม่เกิด Credit ซ้ำ, ถอนเงินไม่ติดลบ |
| **Phase 6** | เชื่อมต่อ ThaID / e-KYC และ Payment/Payout จริงตามสัญญา, PDPA & Security Audit, Closed Pilot | ผ่านการตรวจสัญญา/กฎหมาย, Webhook signature + replay test ผ่าน, พร้อมเปิด Pilot |

---

## 6. โค้ดเริ่มต้นสำหรับ Phase 0–1 (Ready to Scaffold)

### 6.1 Environment Configuration (`.env.example`)

```dotenv
# .env.example
# ห้ามใส่ key จริงลงในไฟล์นี้หรือ commit ขึ้น git

APP_ENV=local # local | sandbox | production
NEXT_PUBLIC_APP_ENV=local
NEXT_PUBLIC_SITE_URL=http://localhost:3000

# Supabase (Auth + PostgreSQL + Private Storage)
NEXT_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_SERVICE_ROLE_KEY=your-server-only-service-role-key

# External Providers (ค่าเริ่มต้นปิด/ไม่ตั้งค่า เพื่อไม่จำลองผลสำเร็จปลอม)
IDENTITY_PROVIDER_MODE=not_configured # not_configured | sandbox | thaid
PAYMENT_PROVIDER_MODE=not_configured  # not_configured | sandbox | live
AI_PROVIDER_MODE=not_configured       # not_configured | sandbox | live
```

### 6.2 Environment Validation & Production Guard (`src/lib/env.ts`)

```ts
// src/lib/env.ts
import { z } from 'zod';

const serverEnvSchema = z.object({
  APP_ENV: z.enum(['local', 'sandbox', 'production']).default('local'),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1).optional(),
  IDENTITY_PROVIDER_MODE: z.enum(['not_configured', 'sandbox', 'thaid']).default('not_configured'),
  PAYMENT_PROVIDER_MODE: z.enum(['not_configured', 'sandbox', 'live']).default('not_configured'),
  AI_PROVIDER_MODE: z.enum(['not_configured', 'sandbox', 'live']).default('not_configured'),
});

export function getServerEnv() {
  const parsed = serverEnvSchema.parse(process.env);

  // Guard: ห้ามใช้โหมด sandbox บน production โดยไม่ได้ตั้งค่าจริง
  if (parsed.APP_ENV === 'production') {
    if (parsed.IDENTITY_PROVIDER_MODE === 'sandbox' || parsed.PAYMENT_PROVIDER_MODE === 'sandbox') {
      throw new Error('SECURITY GUARD: Sandbox provider mode is forbidden in production.');
    }
  }
  return parsed;
}
```

### 6.3 Brand CI Theme (`src/app/globals.css`)

```css
/* src/app/globals.css */
@import "tailwindcss";

:root {
  /* TobDee Brand CI Tokens */
  --ci-orange: #f37321;
  --ci-orange-accessible: #bd4509;
  --ci-orange-hover: #a83d08;
  --ci-navy: #00247d;
  --ci-ink: #132e65;
  --ci-cream: #fdf7f0;
  --ci-surface: #ffffff;
  --ci-line: #ebdfd2;
  --ci-muted: #626779;
  --ci-peach-tint: #ffead8;
  --ci-blue-tint: #e7edf9;

  /* Semantic Status Colors (แยกจากสีแบรนด์) */
  --status-success-bg: #e7f6ec;
  --status-success-text: #146c3a;
  --status-warning-bg: #fff4db;
  --status-warning-text: #8a5600;
  --status-error-bg: #fdecec;
  --status-error-text: #b42318;
}

body {
  background-color: var(--ci-cream);
  color: var(--ci-ink);
  font-family: "Noto Sans Thai", system-ui, -apple-system, BlinkMacSystemFont, "Tahoma", sans-serif;
  line-height: 1.65;
}

.btn-primary {
  background-color: var(--ci-orange-accessible);
  color: #ffffff;
  border: 1px solid var(--ci-orange-accessible);
  border-radius: 9px;
  font-weight: 650;
  min-height: 44px;
  transition: background-color 150ms ease;
}

.btn-primary:hover {
  background-color: var(--ci-orange-hover);
}

.btn-outline {
  background-color: #ffffff;
  color: var(--ci-navy);
  border: 1px solid #e4c5af;
  border-radius: 9px;
  font-weight: 650;
  min-height: 44px;
}
```

### 6.4 Server-Side Route Protection (`src/middleware.ts`)

```ts
// src/middleware.ts
import { NextResponse, type NextRequest } from 'next/server';
import { createServerClient } from '@supabase/ssr';

const PROTECTED_PREFIXES = ['/choose-role', '/respondent', '/researcher', '/admin'];

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (cookiesToSet) => {
          cookiesToSet.forEach(({ name, value, options }) => {
            request.cookies.set(name, value);
            response.cookies.set(name, value, options);
          });
        },
      },
    }
  );

  const { data: { user } } = await supabase.auth.getUser();
  const pathname = request.nextUrl.pathname;
  const isProtected = PROTECTED_PREFIXES.some((p) => pathname.startsWith(p));

  if (isProtected && !user) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', pathname);
    return NextResponse.redirect(loginUrl);
  }

  // ป้องกันเข้า /admin หากไม่ได้รับสิทธิ์ admin/reviewer/finance_operator
  if (pathname.startsWith('/admin') && user) {
    const { data: roles } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id);

    const allowed = roles?.some((r) => ['admin', 'reviewer', 'finance_operator'].includes(r.role));
    if (!allowed) {
      return NextResponse.redirect(new URL('/choose-role', request.url));
    }
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|brand/).*)'],
};
```

### 6.5 Authentication & Role Selection Server Actions (`src/features/auth/actions.ts`)

```ts
// src/features/auth/actions.ts
'use server';

import { redirect } from 'next/navigation';
import { z } from 'zod';
import { createSupabaseServerClient } from '@/lib/supabase/server';

const registerSchema = z.object({
  displayName: z.string().trim().min(2, 'กรุณากรอกชื่ออย่างน้อย 2 ตัวอักษร').max(100),
  email: z.string().trim().email('รูปแบบอีเมลไม่ถูกต้อง'),
  password: z.string().min(8, 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร'),
  acceptTerms: z.literal(true, { errorMap: () => ({ message: 'กรุณายอมรับข้อกำหนดการใช้งาน' }) }),
  acknowledgePrivacy: z.literal(true, { errorMap: () => ({ message: 'กรุณารับทราบประกาศความเป็นส่วนตัว' }) }),
  marketingOptIn: z.boolean().optional().default(false),
});

export async function registerAction(_prevState: unknown, formData: FormData) {
  const parsed = registerSchema.safeParse({
    displayName: formData.get('displayName'),
    email: formData.get('email'),
    password: formData.get('password'),
    acceptTerms: formData.get('acceptTerms') === 'on',
    acknowledgePrivacy: formData.get('acknowledgePrivacy') === 'on',
    marketingOptIn: formData.get('marketingOptIn') === 'on',
  });

  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? 'ข้อมูลไม่ถูกต้อง' };
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      emailRedirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/choose-role`,
      data: { display_name: parsed.data.displayName },
    },
  });

  if (error || !data.user) {
    return { error: 'ไม่สามารถสมัครสมาชิกได้ กรุณาตรวจสอบอีเมลหรือลองใหม่อีกครั้ง' };
  }

  const now = new Date().toISOString();
  await supabase.from('users').upsert({
    id: data.user.id,
    display_name: parsed.data.displayName,
    accepted_terms_version: 'v1.0',
    accepted_terms_at: now,
    acknowledged_privacy_version: 'v1.0',
    acknowledged_privacy_at: now,
    marketing_opt_in: parsed.data.marketingOptIn,
  });

  if (!data.session) {
    return { success: 'ส่งลิงก์ยืนยันไปยังอีเมลของคุณแล้ว กรุณายืนยันอีเมลก่อนเข้าสู่ระบบ' };
  }

  redirect('/choose-role');
}

export async function loginAction(_prevState: unknown, formData: FormData) {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  const nextPath = String(formData.get('next') ?? '/choose-role');

  const supabase = await createSupabaseServerClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    return { error: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง หรือยังไม่ได้ยืนยันอีเมล' };
  }

  const safeNext = nextPath.startsWith('/') && !nextPath.startsWith('//') ? nextPath : '/choose-role';
  redirect(safeNext);
}

export async function selectRoleAction(role: 'respondent' | 'researcher') {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  await supabase.from('user_roles').upsert(
    { user_id: user.id, role },
    { onConflict: 'user_id,role' }
  );

  if (role === 'respondent') {
    await supabase.from('respondent_profiles').upsert(
      { user_id: user.id },
      { onConflict: 'user_id' }
    );
    redirect('/respondent');
  }

  redirect('/researcher');
}

export async function logoutAction() {
  const supabase = await createSupabaseServerClient();
  await supabase.auth.signOut();
  redirect('/login');
}
```

### 6.6 Identity Provider Adapter (`src/features/identity/adapter.ts`)

```ts
// src/features/identity/adapter.ts
import { getServerEnv } from '@/lib/env';

export interface IdentityProviderStatus {
  provider: 'not_configured' | 'sandbox' | 'thaid';
  canVerifyRealMoneyTasks: boolean;
  labelTh: string;
  descriptionTh: string;
}

export function getIdentityProviderStatus(): IdentityProviderStatus {
  const env = getServerEnv();

  if (env.IDENTITY_PROVIDER_MODE === 'not_configured') {
    return {
      provider: 'not_configured',
      canVerifyRealMoneyTasks: false,
      labelTh: 'ยังไม่เชื่อมต่อระบบยืนยันตัวตน (Not Configured)',
      descriptionTh:
        'ระบบยังไม่เชื่อมต่อ ThaID หรือ e-KYC จริง จึงยังไม่เปิดรับงานที่มีค่าตอบแทนเป็นเงินจริง และไม่ขอเก็บเลขบัตรประชาชนดิบในขั้นตอนนี้',
    };
  }

  if (env.IDENTITY_PROVIDER_MODE === 'sandbox') {
    return {
      provider: 'sandbox',
      canVerifyRealMoneyTasks: false,
      labelTh: 'โหมดทดสอบ (Sandbox — ไม่ใช่การยืนยันตัวตนจริง)',
      descriptionTh:
        'ใช้สำหรับทดสอบการทำงานของ Workflow เท่านั้น สถานะในโหมด Sandbox ไม่สามารถนำไปใช้รับหรือถอนเงินจริงได้',
    };
  }

  return {
    provider: 'thaid',
    canVerifyRealMoneyTasks: true,
    labelTh: 'เชื่อมต่อ ThaID แล้ว',
    descriptionTh: 'พร้อมตรวจสอบตัวตนผ่านผู้ให้บริการที่ได้รับอนุญาต',
  };
}
```

### 6.7 Respondent Dashboard (`src/app/respondent/page.tsx`)

```tsx
// src/app/respondent/page.tsx (Server Component)
import { redirect } from 'next/navigation';
import Link from 'next/link';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { getIdentityProviderStatus } from '@/features/identity/adapter';

export default async function RespondentDashboardPage() {
  const supabase = await createSupabaseServerClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) redirect('/login');

  const [{ data: profile }, { data: respondentProfile }, { data: identity }] = await Promise.all([
    supabase.from('users').select('display_name').eq('id', user.id).single(),
    supabase.from('respondent_profiles').select('*').eq('user_id', user.id).maybeSingle(),
    supabase
      .from('identity_verifications')
      .select('status, provider, verified_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  const kycConfig = getIdentityProviderStatus();
  const isProfileComplete = Boolean(
    respondentProfile?.age_band && respondentProfile?.province && respondentProfile?.occupation
  );

  return (
    <div className="space-y-6">
      <section className="rounded-2xl bg-[var(--ci-navy)] border-l-[5px] border-[var(--ci-orange)] p-6 text-white">
        <p className="text-xs font-extrabold tracking-widest text-[#e5ebff]">RESPONDENT WORKSPACE</p>
        <h1 className="mt-1 text-2xl font-bold">สวัสดีคุณ {profile?.display_name ?? 'ผู้ใช้งาน'}</h1>
        <p className="mt-2 text-sm text-[#e5ebff]">
          ยอดค่าตอบแทนทั้งหมดคำนวณจากบัญชี Ledger จริง (ยังไม่มีธุรกรรมใน Phase 1)
        </p>
      </section>

      <div className="rounded-xl border border-[#f3dcc6] bg-[#fff2e5] p-4 text-sm text-[#75513a]">
        <strong>สถานะการยืนยันตัวตน:</strong> {identity?.status ?? 'unverified'} — {kycConfig.labelTh}
        <p className="mt-1 text-xs">{kycConfig.descriptionTh}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-[var(--ci-line)] bg-white p-5">
          <span className="text-xs text-[var(--ci-muted)]">ยอดพร้อมถอน (บาท)</span>
          <strong className="mt-1 block text-3xl text-[var(--ci-navy)]">0.00</strong>
          <small className="text-xs text-[var(--ci-muted)]">รอเชื่อมต่อระบบ Reward Ledger (Phase 5)</small>
        </div>
        <div className="rounded-2xl border border-[var(--ci-line)] bg-white p-5">
          <span className="text-xs text-[var(--ci-muted)]">ยอดรอตรวจคุณภาพ</span>
          <strong className="mt-1 block text-3xl text-[var(--ci-navy)]">0.00</strong>
          <small className="text-xs text-[var(--ci-muted)]">คำตอบที่ส่งแล้วจะแสดงสถานะตามจริง</small>
        </div>
        <div className="rounded-2xl border border-[var(--ci-line)] bg-white p-5">
          <span className="text-xs text-[var(--ci-muted)]">ความสมบูรณ์โปรไฟล์</span>
          <strong className="mt-1 block text-2xl text-[var(--ci-navy)]">
            {isProfileComplete ? 'กรอกเบื้องต้นแล้ว' : 'ยังไม่ครบถ้วน'}
          </strong>
          <Link href="/respondent/profile" className="mt-2 inline-block text-xs font-semibold text-[var(--ci-orange-accessible)] underline">
            จัดการโปรไฟล์สำหรับ Matching →
          </Link>
        </div>
      </div>

      <section className="rounded-2xl border border-[var(--ci-line)] bg-white p-6 text-center">
        <h2 className="text-lg font-bold text-[var(--ci-ink)]">ยังไม่มีแบบสอบถามที่เปิดรับในขณะนี้</h2>
        <p className="mt-1 text-sm text-[var(--ci-muted)]">
          แบบสอบถามจริงจะปรากฏเมื่อผ่านการตรวจสอบและ Publish Gate ใน Phase 2–4
        </p>
      </section>
    </div>
  );
}
```

---

## 7. ขั้นตอนการติดตั้งและชุดทดสอบสำหรับ Phase 0–1

### การรันในเครื่อง (Local Setup)
1. สร้างโปรเจกต์ Next.js:
   ```bash
   npx create-next-app@latest tobdee --typescript --tailwind --eslint --app --src-dir
   npm install @supabase/supabase-js @supabase/ssr zod
   npm install -D vitest @playwright/test
   ```
2. คัดลอก `.env.example` เป็น `.env.local` และใส่ค่า `NEXT_PUBLIC_SUPABASE_URL` กับ `NEXT_PUBLIC_SUPABASE_ANON_KEY` จากโปรเจกต์ Supabase
3. รันไฟล์ Migration `supabase/migrations/202612130001_phase1_core.sql` ผ่าน Supabase CLI (`supabase db push`)
4. แยกไฟล์ภาพโลโก้ Base64 จาก `TobDee_Website_V3_CI.html` ไปวางที่ `public/brand/tobdee-lockup.png` และ `public/brand/tobdee-symbol.png`
5. รัน `npm run dev` เพื่อตรวจสอบ Landing Page และ Auth Flow

### Checklist ทดสอบก่อนขึ้น Phase 2 (Acceptance Criteria Phase 0–1)
* **SSR & Responsive:** เปิด `/` โดยปิด JavaScript แล้วเนื้อหาหลักยังแสดงผลครบ ไม่หน้าขาว และแสดงผลถูกต้องทั้งขนาดหน้าจอ `375px` (Mobile) และ `1280px` (Desktop)
* **Real Auth & Persistence:** สมัครสมาชิกจริง, ยืนยันอีเมล, เข้าสู่ระบบ, แก้ไขโปรไฟล์แล้วรีเฟรชหน้าเว็บ ข้อมูลต้องคงอยู่ใน PostgreSQL ไม่ใช่ `localStorage`
* **Logout & Route Protection:** กด Logout แล้วลองเข้า `/respondent` หรือ `/researcher` โดยตรง ต้องถูก Redirect ไป `/login` จากฝั่ง Server
* **Multi-Role & Authorization:** บัญชีเดียวเลือกสลับระหว่าง `respondent` และ `researcher` ได้ แต่ไม่สามารถยิงคำสั่งเพิ่ม role `admin` ให้ตนเองผ่าน API ได้ (ถูกบล็อกด้วย RLS Policy)
* **No Cross-Account Access (IDOR):** ทดสอบ query ข้อมูล `respondent_profiles` ของ User B ด้วย Session ของ User A ต้องได้ผลลัพธ์ว่างหรือ Denied