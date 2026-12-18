"use client";

import React, { useCallback, useState } from "react";
import Link from "next/link";
import { StatusBadge } from "@/components/profile-ui/StatusBadge";
import { apiRequest } from "@/lib/api/client";

export interface ProjectDetail {
  id: string;
  title: string;
  description: string | null;
  objective: string;
  category: string;
  researcher_type: string;
  institution_name: string | null;
  advisor_name: string | null;
  status: string;
  risk_level: string;
  requires_ethics_approval: boolean;
}

export interface AnalyticsData {
  totalResponses: number;
  averageDurationSeconds: number;
  statusCounts: Record<string, number>;
  qualityFlagCounts: Record<string, number>;
  completionProgress: {
    targetTotal: number;
    filledTotal: number;
    percent: number;
  };
}

export interface ProjectWalletData {
  availableSatang: number;
  reservedSatang: number;
}

interface ManageSurveyProjectClientProps {
  projectId: string;
  initialProject: ProjectDetail | null;
  initialAnalytics: AnalyticsData | null;
  initialWallet: ProjectWalletData | null;
}

export function ManageSurveyProjectClient({
  projectId,
  initialProject,
  initialAnalytics,
  initialWallet,
}: ManageSurveyProjectClientProps) {
  const [loading, setLoading] = useState(false);
  const [project, setProject] = useState<ProjectDetail | null>(initialProject);
  const [analytics, setAnalytics] = useState<AnalyticsData | null>(initialAnalytics);
  const [wallet, setWallet] = useState<ProjectWalletData | null>(initialWallet);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [projRes, analyticsRes, walletRes] = await Promise.all([
      apiRequest<{ project: ProjectDetail }>(`/api/v1/my-surveys/${projectId}`),
      apiRequest<AnalyticsData>(`/api/v1/my-surveys/${projectId}/analytics`),
      apiRequest<ProjectWalletData>(`/api/v1/my-surveys/${projectId}/wallet`),
    ]);

    if (projRes.ok) setProject(projRes.data.project);
    if (analyticsRes.ok) setAnalytics(analyticsRes.data);
    if (walletRes.ok) setWallet(walletRes.data);
    setLoading(false);
  }, [projectId]);

  async function runAiReview() {
    setBusy(true);
    setActionMessage(null);
    const res = await apiRequest(`/api/v1/my-surveys/${projectId}/ai-review`, {
      method: "POST",
      body: JSON.stringify({}),
    });
    setBusy(false);
    setActionMessage(
      res.ok
        ? "ส่งตรวจ AI Questionnaire & Ethics Screening เรียบร้อยแล้ว"
        : "ไม่สามารถเรียก AI Screening ได้ในขณะนี้",
    );
    await loadAll();
  }

  async function runPublish() {
    setBusy(true);
    setActionMessage(null);
    const res = await apiRequest(`/api/v1/my-surveys/${projectId}/publish`, {
      method: "POST",
      body: JSON.stringify({}),
    });
    setBusy(false);
    setActionMessage(
      res.ok
        ? "ดำเนินการเผยแพร่ / ส่งตรวจตามขั้นตอนเรียบร้อยแล้ว"
        : "ยังไม่ผ่านเงื่อนไขการเผยแพร่ (ต้องมีคำถาม กลุ่มเป้าหมาย งบประมาณ และผ่านเกณฑ์จริยธรรม)",
    );
    await loadAll();
  }

  if (loading) {
    return (
      <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6 text-xs text-[var(--tb-text-secondary)]">
        กำลังโหลดข้อมูลโครงการ...
      </div>
    );
  }

  if (!project) {
    return (
      <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-8 text-center">
        <p className="text-sm font-medium">ไม่พบโครงการหรือคุณไม่มีสิทธิ์เข้าถึง</p>
        <Link href="/my-surveys" className="mt-3 inline-block text-xs text-[var(--tb-brand-accent)] underline">
          กลับไปแบบสอบถามของฉัน
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div>
          <Link href="/my-surveys" className="text-xs text-[var(--tb-text-secondary)] hover:underline">
            ← แบบสอบถามของฉัน
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-bold">{project.title}</h1>
            <StatusBadge label={project.status} tone="neutral" />
            <StatusBadge label={`Risk: ${project.risk_level}`} tone="warning" />
          </div>
          <p className="mt-1 text-xs text-[var(--tb-text-secondary)]">
            {project.objective}
            {project.institution_name ? ` · หน่วยงาน: ${project.institution_name}` : ""}
            {project.advisor_name ? ` · ที่ปรึกษา: ${project.advisor_name}` : ""}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <a
            href={`/api/v1/my-surveys/${projectId}/export?format=csv`}
            className="rounded-xl border border-[var(--tb-border)] bg-[var(--tb-surface)] px-3 py-2 text-xs font-medium hover:bg-[var(--tb-surface-subtle)]"
          >
            Export CSV
          </a>
          <a
            href={`/api/v1/my-surveys/${projectId}/export?format=xlsx`}
            className="rounded-xl border border-[var(--tb-border)] bg-[var(--tb-surface)] px-3 py-2 text-xs font-medium hover:bg-[var(--tb-surface-subtle)]"
          >
            Export Excel (.xlsx)
          </a>
        </div>
      </div>

      {actionMessage && (
        <div className="rounded-xl border border-[var(--tb-border)] bg-[var(--tb-surface-subtle)] px-4 py-3 text-xs">
          {actionMessage}
        </div>
      )}

      {/* Analytics & Project Wallet Summary */}
      <div className="grid gap-4 sm:grid-cols-4">
        <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-4">
          <p className="text-xs text-[var(--tb-text-secondary)]">คำตอบทั้งหมด</p>
          <p className="mt-1.5 text-2xl font-bold">{analytics?.totalResponses ?? 0}</p>
        </div>
        <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-4">
          <p className="text-xs text-[var(--tb-text-secondary)]">ความคืบหน้า Quota</p>
          <p className="mt-1.5 text-2xl font-bold">
            {analytics?.completionProgress.percent ?? 0}%
          </p>
          <p className="text-[11px] text-[var(--tb-text-secondary)]">
            {analytics?.completionProgress.filledTotal ?? 0} / {analytics?.completionProgress.targetTotal ?? 0} คน
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-4">
          <p className="text-xs text-[var(--tb-text-secondary)]">งบโครงการคงเหลือ</p>
          <p className="mt-1.5 text-2xl font-bold">
            {(((wallet?.availableSatang ?? 0) / 100)).toFixed(2)} ฿
          </p>
        </div>
        <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-4">
          <p className="text-xs text-[var(--tb-text-secondary)]">งบที่สำรองไว้ (Reserved)</p>
          <p className="mt-1.5 text-2xl font-bold">
            {(((wallet?.reservedSatang ?? 0) / 100)).toFixed(2)} ฿
          </p>
        </div>
      </div>

      {/* Creator Workflow Actions */}
      <div className="space-y-3 rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-6">
        <h2 className="text-base font-bold">เครื่องมือจัดการโครงการ (Survey Creator Workspace)</h2>
        <p className="text-xs text-[var(--tb-text-secondary)]">
          รองรับ Survey Builder, Target Audience, Reward Config, AI Questionnaire Checker, AI Ethics Screening, เอกสารจริยธรรม และ Analytics ครบทุกฟังก์ชันภายใต้บัญชีเดิม
        </p>
        <div className="flex flex-wrap gap-2 pt-2">
          <button
            type="button"
            disabled={busy}
            onClick={runAiReview}
            className="rounded-xl border border-[var(--tb-border)] px-4 py-2 text-xs font-medium hover:bg-[var(--tb-surface-subtle)] disabled:opacity-50"
          >
            เรียกใช้ AI Checker &amp; Ethics Screening
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={runPublish}
            className="rounded-xl bg-[var(--tb-brand-accent)] px-4 py-2 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-50"
          >
            ตรวจสอบเงื่อนไข &amp; เผยแพร่แบบสอบถาม
          </button>
        </div>
      </div>

      {/* Status & Quality Breakdown */}
      {analytics && (
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5">
            <h3 className="text-sm font-semibold">สรุปสถานะคำตอบ</h3>
            <div className="mt-3 space-y-1.5 text-xs">
              {Object.keys(analytics.statusCounts).length === 0 ? (
                <p className="text-[var(--tb-text-secondary)]">ยังไม่มีคำตอบ</p>
              ) : (
                Object.entries(analytics.statusCounts).map(([status, count]) => (
                  <div key={status} className="flex justify-between">
                    <span>{status}</span>
                    <span className="font-semibold">{count}</span>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--tb-border)] bg-[var(--tb-surface)] p-5">
            <h3 className="text-sm font-semibold">สรุป Quality Flags</h3>
            <div className="mt-3 space-y-1.5 text-xs">
              {Object.keys(analytics.qualityFlagCounts).length === 0 ? (
                <p className="text-[var(--tb-text-secondary)]">ยังไม่มีรายการ Flag</p>
              ) : (
                Object.entries(analytics.qualityFlagCounts).map(([code, count]) => (
                  <div key={code} className="flex justify-between">
                    <span>{code}</span>
                    <span className="font-semibold">{count}</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
