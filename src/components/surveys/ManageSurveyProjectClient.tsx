"use client";

import React from "react";
import Link from "next/link";
import { StatusBadge } from "@/components/profile-ui/StatusBadge";
import { ProjectSetup } from "./ProjectSetup";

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
}

interface ManageSurveyProjectClientProps {
  projectId: string;
  initialProject: ProjectDetail | null;
  initialAnalytics: AnalyticsData | null;
}

export function ManageSurveyProjectClient({
  projectId,
  initialProject,
  initialAnalytics,
}: ManageSurveyProjectClientProps) {
  const project = initialProject;
  const analytics = initialAnalytics;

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

      <section className="td-feature">
        <h2>แบบสอบถาม</h2>
        <p>เขียนคำถาม จัดลำดับ และลองตอบในมุมผู้ตอบได้เอง บันทึกร่างได้โดยยังไม่เผยแพร่</p>
        <Link className="td-primary" href={`/my-surveys/${projectId}/edit`}>สร้างหรือแก้ไขแบบสอบถาม →</Link>
      </section>

      <ProjectSetup key={projectId} projectId={projectId}/>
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
