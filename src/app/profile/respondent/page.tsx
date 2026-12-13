"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ProfileShell, type NavItem } from "@/components/profile-ui/ProfileShell";
import { StatusBadge } from "@/components/profile-ui/StatusBadge";
import { apiRequest, DRAFT_STORAGE_KEYS } from "@/lib/api/client";
import { calculateRespondentCompletion } from "@/modules/profiles/completion";
import {
  EDUCATION_OPTIONS,
  GENDER_OPTIONS,
  INCOME_RANGE_OPTIONS,
  INTEREST_OPTIONS,
  OCCUPATION_OPTIONS,
  PROVINCE_OPTIONS,
  REGION_OPTIONS,
} from "@/modules/profiles/options";

const NAV_ITEMS: readonly NavItem[] = [
  { key: "home", label: "หน้า Home ผู้ตอบ", href: "/respondent" },
  { key: "overview", label: "ภาพรวม" },
  { key: "matching", label: "โปรไฟล์และการจับคู่" },
  { key: "history", label: "ประวัติการตอบ" },
  { key: "rewards", label: "Reward (Sandbox)" },
  { key: "privacy", label: "ความเป็นส่วนตัว & PDPA" },
];

interface ProfileData {
  display_alias?: string | null;
  age_confirmed_18_plus?: boolean;
  age_verification_source?: string;
  gender?: string | null;
  region?: string | null;
  province?: string | null;
  education_level?: string | null;
  occupations?: string[];
  income_range?: string | null;
  interests?: string[];
}

function labelOf(
  options: readonly { value: string; label: string }[],
  value: string | null | undefined,
) {
  if (!value) return "ยังไม่ระบุ";
  return options.find((o) => o.value === value)?.label ?? value;
}

export default function RespondentProfilePage() {
  const [activeTab, setActiveTab] = useState("overview");
  const [profile, setProfile] = useState<ProfileData>({});
  const [loading, setLoading] = useState(true);
  const [isDemoMode, setIsDemoMode] = useState(true);
  const [erasureMessage, setErasureMessage] = useState<string | null>(null);
  const [erasureLoading, setErasureLoading] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const res = await apiRequest<{
        profile: ProfileData | null;
      }>("/api/v1/respondent/profile");

      if (cancelled) return;

      if (res.ok && res.data.profile) {
        setProfile(res.data.profile);
        setIsDemoMode(Boolean(res.meta?.isMock));
      } else {
        setIsDemoMode(true);
        try {
          const saved = window.localStorage.getItem(
            DRAFT_STORAGE_KEYS.respondent,
          );
          if (saved) {
            setProfile(JSON.parse(saved) as ProfileData);
          }
        } catch {
          // Ignore storage errors
        }
      }
      setLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const completion = calculateRespondentCompletion(profile);
  const alias = profile.display_alias?.trim() || "ผู้ตอบแบบสอบถาม";
  const initials = alias.slice(0, 2).toUpperCase();

  const handleRequestErasure = async () => {
    setErasureLoading(true);
    setErasureMessage(null);
    const res = await apiRequest("/api/v1/privacy/erasure-requests", {
      method: "POST",
      body: JSON.stringify({ notes: "Submitted from respondent profile UI" }),
    });
    setErasureLoading(false);

    if (res.ok) {
      setErasureMessage(
        "บันทึกคำขอลบข้อมูลแล้ว (สถานะ: REQUESTED) ระบบจะตรวจภาระผูกพันค้างจ่ายก่อนดำเนินการ",
      );
    } else if (
      res.error.code === "ERR_BACKEND_NOT_CONFIGURED" ||
      res.error.code === "ERR_UNAUTHENTICATED"
    ) {
      setErasureMessage(
        "Preview Mode: ยังไม่เชื่อมต่อ Supabase จริง จึงยังไม่ได้ส่งคำขอไปยังฐานข้อมูล",
      );
    } else {
      setErasureMessage("ไม่สามารถส่งคำขอได้ในขณะนี้ กรุณาลองใหม่");
    }
  };

  return (
    <ProfileShell
      roleLabel="โปรไฟล์ผู้ตอบแบบสอบถาม (ส่วนตัว)"
      navItems={NAV_ITEMS}
      activeKey={activeTab}
      onSelectTab={setActiveTab}
      isDemoMode={isDemoMode}
    >
      <div className="space-y-6">
        {/* Profile Header (Private by default — never a public freelancer profile) */}
        <section className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="flex items-center gap-4">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[var(--tb-surface-subtle)] text-base font-bold">
                {initials}
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-xl font-bold">{alias}</h1>
                  <StatusBadge label="โปรไฟล์ส่วนตัว" tone="neutral" />
                  <StatusBadge
                    label={
                      profile.age_confirmed_18_plus
                        ? "อายุ 18+ (Self-declared)"
                        : "ยังไม่ระบุอายุ 18+"
                    }
                    tone={profile.age_confirmed_18_plus ? "accent" : "warning"}
                  />
                  <StatusBadge label="e-KYC: Mock / ยังไม่ยืนยัน" tone="neutral" />
                </div>
                <p className="text-xs text-[var(--tb-text-secondary)]">
                  ผู้วิจัยจะไม่เห็นชื่อจริง อีเมล เบอร์โทร หรือข้อมูลติดต่อของคุณ
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link
                href="/respondent"
                className="shrink-0 rounded-xl bg-[var(--tb-control-selected)] px-4 py-2 text-center text-sm font-medium text-[var(--tb-control-selected-text)] hover:opacity-90"
              >
                ไปหน้า Home ผู้ตอบ →
              </Link>
              <Link
                href="/onboarding/respondent"
                className="shrink-0 rounded-xl border border-[var(--tb-border)] px-4 py-2 text-center text-sm font-medium hover:bg-[var(--tb-surface-subtle)]"
              >
                แก้ไขโปรไฟล์
              </Link>
            </div>
          </div>
        </section>

        {loading && (
          <p className="text-sm text-[var(--tb-text-secondary)]">กำลังโหลดข้อมูล...</p>
        )}

        {/* Overview Tab */}
        {!loading && activeTab === "overview" && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5">
                <p className="text-xs text-[var(--tb-text-secondary)]">
                  แบบสอบถามที่ตอบแล้ว
                </p>
                <p className="mt-2 text-2xl font-bold">0</p>
              </div>
              <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5">
                <p className="text-xs text-[var(--tb-text-secondary)]">
                  Reward รอตรวจสอบ
                </p>
                <p className="mt-2 text-2xl font-bold">0.00 ฿</p>
              </div>
              <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-[var(--tb-text-secondary)]">
                    ยอดคงเหลือจำลอง
                  </p>
                  <StatusBadge label="Sandbox" tone="warning" />
                </div>
                <p className="mt-2 text-2xl font-bold">0.00 ฿</p>
                <p className="mt-1 text-[11px] text-[var(--tb-text-secondary)]">
                  ไม่ใช่เงินจริง — ยังไม่เชื่อมต่อระบบโอนเงิน
                </p>
              </div>
            </div>

            {/* Subtle profile completion widget (separate from identity & age) */}
            <section className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h2 className="text-base font-semibold">
                    ความครบถ้วนของโปรไฟล์ (เพื่อการจับคู่)
                  </h2>
                  <p className="text-xs text-[var(--tb-text-secondary)]">
                    ทำแล้ว {completion.completedSteps} จาก {completion.totalSteps} ส่วน
                    ({completion.percent}%) — ไม่บังคับเปิดเผยข้อมูลอ่อนไหว
                  </p>
                </div>
                <Link
                  href="/onboarding/respondent"
                  className="text-sm font-medium text-[var(--tb-brand-accent)] hover:underline"
                >
                  ตั้งค่าต่อ →
                </Link>
              </div>
              <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-[var(--tb-surface-subtle)]">
                <div
                  className="h-full bg-[var(--tb-text-primary)] transition-all"
                  style={{ width: `${completion.percent}%` }}
                />
              </div>
            </section>
          </div>
        )}

        {/* Matching Tab */}
        {!loading && activeTab === "matching" && (
          <section className="divide-y divide-[var(--tb-border)] rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)]">
            {[
              { label: "เพศ", value: labelOf(GENDER_OPTIONS, profile.gender) },
              {
                label: "ภูมิภาค / จังหวัด",
                value: `${labelOf(REGION_OPTIONS, profile.region)} / ${labelOf(PROVINCE_OPTIONS, profile.province)}`,
              },
              {
                label: "ระดับการศึกษา",
                value: labelOf(EDUCATION_OPTIONS, profile.education_level),
              },
              {
                label: "อาชีพ",
                value:
                  profile.occupations && profile.occupations.length > 0
                    ? profile.occupations
                        .map((o) => labelOf(OCCUPATION_OPTIONS, o))
                        .join(", ")
                    : "ยังไม่ระบุ",
              },
              {
                label: "ช่วงรายได้",
                value: labelOf(INCOME_RANGE_OPTIONS, profile.income_range),
              },
            ].map((row) => (
              <div key={row.label} className="px-6 py-4">
                <p className="text-xs text-[var(--tb-text-secondary)]">{row.label}</p>
                <p className="mt-1 text-sm font-medium">{row.value}</p>
              </div>
            ))}
            <div className="px-6 py-4">
              <p className="text-xs text-[var(--tb-text-secondary)]">ความสนใจ</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {profile.interests && profile.interests.length > 0 ? (
                  profile.interests.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-[var(--tb-surface-subtle)] px-3 py-1 text-xs font-medium"
                    >
                      {labelOf(INTEREST_OPTIONS, tag)}
                    </span>
                  ))
                ) : (
                  <p className="text-sm text-[var(--tb-text-secondary)]">ยังไม่ระบุ</p>
                )}
              </div>
            </div>
          </section>
        )}

        {/* History Tab */}
        {!loading && activeTab === "history" && (
          <section className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-8 text-center">
            <p className="text-sm font-medium">ยังไม่มีประวัติการตอบแบบสอบถาม</p>
            <p className="mt-1 text-xs text-[var(--tb-text-secondary)]">
              หน้าค้นหาและตอบแบบสอบถามจะถูกเชื่อมต่อเมื่อเสร็จ Backend Step 6 และได้รับ UI Reference
            </p>
          </section>
        )}

        {/* Rewards Tab */}
        {!loading && activeTab === "rewards" && (
          <section className="space-y-4 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">Reward Wallet (Sandbox)</h2>
              <StatusBadge label="เงินจำลอง — ถอนจริงไม่ได้" tone="warning" />
            </div>
            <p className="text-sm text-[var(--tb-text-secondary)]">
              ระบบ Reward Ledger แบบ Double-Entry จะเชื่อมต่อใน Backend Step 7
              เพื่อป้องกันการจ่ายซ้ำและการใช้ยอดที่ไม่มีเงินรองรับ
            </p>
          </section>
        )}

        {/* Privacy & Erasure Tab */}
        {!loading && activeTab === "privacy" && (
          <section className="space-y-4 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
            <h2 className="text-base font-semibold">ความเป็นส่วนตัวและสิทธิ PDPA</h2>
            <ul className="list-disc space-y-1.5 pl-5 text-sm text-[var(--tb-text-secondary)]">
              <li>
                <strong>Identity Data:</strong> ลบข้อมูลระบุตัวตนที่ไม่จำเป็นเมื่อคำขอได้รับการยืนยัน
              </li>
              <li>
                <strong>Research Responses:</strong> แยกจัดการระหว่าง Pseudonymized และ Anonymized ถาวร
              </li>
              <li>
                <strong>Financial Ledger:</strong> เก็บเฉพาะข้อมูลที่จำเป็นต่อบัญชี/ภาษีตามระยะเวลาที่กฎหมายกำหนด
              </li>
              <li>
                หากมี Reward รอตรวจสอบ, Appeal หรือ Withdrawal ค้างอยู่ ระบบจะเข้าสู่สถานะ{" "}
                <code className="rounded bg-[var(--tb-surface-subtle)] px-1 text-xs">
                  PENDING_OBLIGATIONS
                </code>{" "}
                ก่อนลบข้อมูล
              </li>
            </ul>

            <button
              type="button"
              disabled={erasureLoading}
              onClick={handleRequestErasure}
              className="rounded-xl border border-[var(--tb-danger)] px-4 py-2 text-sm font-medium text-[var(--tb-danger)] hover:bg-[#c43d3d]/5 disabled:opacity-50"
            >
              {erasureLoading ? "กำลังส่งคำขอ..." : "ยื่นคำขอลบข้อมูลส่วนบุคคล (PDPA)"}
            </button>

            {erasureMessage && (
              <p className="text-xs text-[var(--tb-text-primary)]">{erasureMessage}</p>
            )}
          </section>
        )}
      </div>
    </ProfileShell>
  );
}
