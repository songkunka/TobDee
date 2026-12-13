"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { ProfileShell, type NavItem } from "@/components/profile-ui/ProfileShell";
import { StatusBadge } from "@/components/profile-ui/StatusBadge";
import { apiRequest, DRAFT_STORAGE_KEYS } from "@/lib/api/client";
import { calculateResearcherCompletion } from "@/modules/profiles/completion";
import {
  RESEARCH_CATEGORY_OPTIONS,
  RESEARCHER_TYPE_OPTIONS,
} from "@/modules/profiles/options";

const NAV_ITEMS: readonly NavItem[] = [
  { key: "home", label: "หน้า Home ผู้วิจัย", href: "/researcher" },
  { key: "overview", label: "ภาพรวม" },
  { key: "projects", label: "โครงการวิจัย" },
  { key: "interests", label: "หมวดงานวิจัย" },
  { key: "billing", label: "การเงิน (Sandbox)" },
  { key: "settings", label: "ตั้งค่าบัญชี" },
];

interface ResearcherProfileData {
  display_name?: string | null;
  researcher_type?: string | null;
  institution_name?: string | null;
  institution_verification_status?: string | null;
  research_categories?: string[];
  bio?: string | null;
}

interface ProjectSummary {
  id: string;
  title: string;
  category: string;
  status: string;
}

function labelOf(
  options: readonly { value: string; label: string }[],
  value: string | null | undefined,
) {
  if (!value) return "ยังไม่ระบุ";
  return options.find((o) => o.value === value)?.label ?? value;
}

export default function ResearcherProfilePage() {
  const [activeTab, setActiveTab] = useState("overview");
  const [profile, setProfile] = useState<ResearcherProfileData>({});
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      const [profRes, projRes] = await Promise.all([
        apiRequest<{ profile: ResearcherProfileData | null }>(
          "/api/v1/researcher/profile",
        ),
        apiRequest<{ projects: ProjectSummary[] }>("/api/v1/researcher/projects"),
      ]);

      if (cancelled) return;

      if (profRes.ok && profRes.data.profile) {
        setProfile(profRes.data.profile);
      } else {
        try {
          const saved = window.localStorage.getItem(
            DRAFT_STORAGE_KEYS.researcher,
          );
          if (saved) setProfile(JSON.parse(saved) as ResearcherProfileData);
        } catch {
          // Ignore storage errors
        }
      }

      if (projRes.ok) {
        setProjects(projRes.data.projects);
      }
      setLoading(false);
    }
    load();
    return () => {
      cancelled = true;
    };
  }, []);

  const completion = calculateResearcherCompletion(profile);
  const displayName = profile.display_name?.trim() || "ผู้วิจัย";

  return (
    <ProfileShell
      roleLabel="โปรไฟล์ผู้สร้างแบบสอบถาม"
      navItems={NAV_ITEMS}
      activeKey={activeTab}
      onSelectTab={setActiveTab}
      isDemoMode
    >
      <div className="space-y-6">
        <section className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-xl font-bold">{displayName}</h1>
                <StatusBadge
                  label={labelOf(RESEARCHER_TYPE_OPTIONS, profile.researcher_type)}
                  tone="neutral"
                />
                <StatusBadge
                  label="ยังไม่ยืนยันสถาบัน (Unverified)"
                  tone="warning"
                />
              </div>
              {profile.institution_name && (
                <p className="text-sm text-[var(--tb-text-secondary)]">
                  {profile.institution_name}
                </p>
              )}
              <p className="text-xs text-[var(--tb-text-secondary)]">
                สถานะบัญชีผู้วิจัยไม่ถือเป็นการอนุมัติจริยธรรมการวิจัย —
                ทุกโครงการในช่วง Closed Beta ต้องผ่าน Admin Review ก่อนเผยแพร่
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Link
                href="/researcher"
                className="shrink-0 rounded-xl bg-[var(--tb-control-selected)] px-4 py-2 text-center text-sm font-medium text-[var(--tb-control-selected-text)] hover:opacity-90"
              >
                ไปหน้า Home ผู้วิจัย →
              </Link>
              <Link
                href="/onboarding/researcher"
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

        {!loading && activeTab === "overview" && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-4">
              <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5">
                <p className="text-xs text-[var(--tb-text-secondary)]">โครงการทั้งหมด</p>
                <p className="mt-2 text-2xl font-bold">{projects.length}</p>
              </div>
              <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5">
                <p className="text-xs text-[var(--tb-text-secondary)]">กำลังเก็บข้อมูล</p>
                <p className="mt-2 text-2xl font-bold">
                  {projects.filter((p) => p.status === "PUBLISHED").length}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5">
                <p className="text-xs text-[var(--tb-text-secondary)]">ปิดโครงการแล้ว</p>
                <p className="mt-2 text-2xl font-bold">
                  {projects.filter((p) => p.status === "CLOSED").length}
                </p>
              </div>
              <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5">
                <p className="text-xs text-[var(--tb-text-secondary)]">
                  ความครบถ้วนโปรไฟล์
                </p>
                <p className="mt-2 text-2xl font-bold">{completion.percent}%</p>
              </div>
            </div>

            {profile.bio && (
              <section className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
                <h2 className="text-sm font-semibold">เกี่ยวกับงานวิจัย</h2>
                <p className="mt-2 text-sm text-[var(--tb-text-secondary)]">
                  {profile.bio}
                </p>
              </section>
            )}
          </div>
        )}

        {!loading && activeTab === "projects" && (
          <section className="space-y-3 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
            <h2 className="text-base font-semibold">โครงการวิจัยของคุณ</h2>
            {projects.length === 0 ? (
              <p className="py-6 text-center text-sm text-[var(--tb-text-secondary)]">
                ยังไม่มีโครงการ — หน้า Survey Builder จะสร้างเมื่อได้รับ UI Reference
                (Backend API พร้อมแล้วที่{" "}
                <code className="rounded bg-[var(--tb-surface-subtle)] px-1 text-xs">
                  /api/v1/researcher/projects
                </code>
                )
              </p>
            ) : (
              <div className="divide-y divide-[var(--tb-border)]">
                {projects.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between gap-4 py-3 text-sm"
                  >
                    <div>
                      <p className="font-medium">{p.title}</p>
                      <p className="text-xs text-[var(--tb-text-secondary)]">
                        {labelOf(RESEARCH_CATEGORY_OPTIONS, p.category)}
                      </p>
                    </div>
                    <StatusBadge label={p.status} tone="neutral" />
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        {!loading && activeTab === "interests" && (
          <section className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
            <h2 className="text-base font-semibold">หมวดงานวิจัยที่สนใจ</h2>
            <div className="mt-3 flex flex-wrap gap-2">
              {profile.research_categories &&
              profile.research_categories.length > 0 ? (
                profile.research_categories.map((cat) => (
                  <span
                    key={cat}
                    className="rounded-full bg-[var(--tb-surface-subtle)] px-3 py-1 text-xs font-medium"
                  >
                    {labelOf(RESEARCH_CATEGORY_OPTIONS, cat)}
                  </span>
                ))
              ) : (
                <p className="text-sm text-[var(--tb-text-secondary)]">ยังไม่ระบุ</p>
              )}
            </div>
          </section>
        )}

        {!loading && activeTab === "billing" && (
          <section className="space-y-3 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base font-semibold">การเงินและค่าบริการ (Sandbox)</h2>
              <StatusBadge label="Sandbox" tone="warning" />
            </div>
            <p className="text-sm text-[var(--tb-text-secondary)]">
              โครงสร้างราคาทดลอง (Choice A — อ่านจาก{" "}
              <code className="rounded bg-[var(--tb-surface-subtle)] px-1 text-xs">
                system_configs
              </code>
              ): แยกแสดง <strong>Reward ผู้ตอบ</strong> และ{" "}
              <strong>Platform Fee (35% บวกเพิ่ม)</strong> อย่างชัดเจน (ตัวอย่าง: Reward 20.00 ฿ +
              Fee 7.00 ฿ = 27.00 ฿ / คำตอบ)
            </p>
          </section>
        )}

        {!loading && activeTab === "settings" && (
          <section className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
            <h2 className="text-base font-semibold">ตั้งค่าบัญชี</h2>
            <p className="mt-2 text-sm text-[var(--tb-text-secondary)]">
              หากต้องการใช้บัญชีเดียวกันเป็นผู้ตอบแบบสอบถามด้วย สามารถตั้งค่าได้ที่{" "}
              <Link
                href="/profile/respondent"
                className="font-medium text-[var(--tb-brand-accent)] hover:underline"
              >
                โปรไฟล์ผู้ตอบแบบสอบถาม
              </Link>
            </p>
          </section>
        )}
      </div>
    </ProfileShell>
  );
}
