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

CREATE POLICY "users_insert_own" ON public.users
  FOR INSERT WITH CHECK (auth.uid() = id AND is_demo_account = FALSE);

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

CREATE POLICY "profile_attributes_own_self_update" ON public.profile_attributes
  FOR UPDATE USING (
    auth.uid() = user_id
    AND source = 'self_reported'
  )
  WITH CHECK (
    auth.uid() = user_id
    AND source = 'self_reported'
    AND verification_status = 'unverified'
  );

CREATE POLICY "identity_verifications_select_own" ON public.identity_verifications
  FOR SELECT USING (auth.uid() = user_id);

-- หมายเหตุ: audit_logs และ identity_verifications write ทำผ่าน Server Service Role เท่านั้นเพื่อป้องกันการปลอมแปลงสถานะจากฝั่ง Client
