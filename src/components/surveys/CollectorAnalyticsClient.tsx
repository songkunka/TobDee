'use client';

import React, { useState, useTransition } from 'react';
import { DeeDee } from '@/components/brand/DeeDee';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import { InfoTip } from '@/components/ui/InfoTip';
import { NavLoadingDots } from '@/components/ui/NavLoadingDots';
import {
  AUTOMATED_QUALITY_CRITERIA_COPY,
  evaluateProjectQualityStatus,
  formatDurationThai,
  projectStatusMeta,
} from './collector-meta';
import './collector-pages.css';

export interface ProjectAnalyticsSummary {
  id: string;
  title: string;
  categoryLabel: string;
  status: string;
  totalResponses: number;
  approvedResponses: number;
  flaggedCount: number;
  averageDurationSeconds: number;
  quotaTarget: number;
  quotaFilled: number;
}

export function CollectorAnalyticsClient({
  projects,
}: {
  projects: ProjectAnalyticsSummary[];
}) {
  const router = useRouter();
  const [navPending, startTransition] = useTransition();
  const [pendingTarget, setPendingTarget] = useState<string | null>(null);

  function openProjectRoute(href: string) {
    setPendingTarget(href);
    startTransition(() => {
      router.push(href);
    });
  }

  const totalResponses = projects.reduce((sum, p) => sum + p.totalResponses, 0);
  const totalQuotaTarget = projects.reduce((sum, p) => sum + p.quotaTarget, 0);
  const totalQuotaFilled = projects.reduce((sum, p) => sum + p.quotaFilled, 0);
  const totalFlagged = projects.reduce((sum, p) => sum + p.flaggedCount, 0);

  const weightedDuration = projects.reduce(
    (acc, p) =>
      p.averageDurationSeconds > 0 && p.totalResponses > 0
        ? {
            sum: acc.sum + p.averageDurationSeconds * p.totalResponses,
            count: acc.count + p.totalResponses,
          }
        : acc,
    { sum: 0, count: 0 },
  );
  const overallAvgSec =
    weightedDuration.count > 0
      ? Math.round(weightedDuration.sum / weightedDuration.count)
      : 0;

  const overallPercent =
    totalQuotaTarget > 0
      ? Math.min(100, Math.round((totalQuotaFilled / totalQuotaTarget) * 100))
      : 0;

  return (
    <div className="cp-view">
      {/* KPI Summary */}
      <div className="cp-kpis">
        <div className="cp-kpi cp-kpi-accent">
          <div>
            <small>คำตอบทั้งหมดทุกแบบสอบถาม</small>
            <strong>{totalResponses.toLocaleString('th-TH')}</strong>
            <span className="cp-kpi-sub">จาก {projects.length} แบบสอบถาม</span>
          </div>
          <span className="cp-kpi-icon" aria-hidden="true">
            <Icon name="responses" size={21} />
          </span>
        </div>

        <div className="cp-kpi">
          <div>
            <small>ความคืบหน้าโควตารวม</small>
            <strong>{overallPercent}%</strong>
            <span className="cp-kpi-sub">
              {totalQuotaFilled.toLocaleString('th-TH')} /{' '}
              {totalQuotaTarget.toLocaleString('th-TH')} คน
            </span>
          </div>
          <span className="cp-kpi-icon cp-kpi-icon-mint" aria-hidden="true">
            <Icon name="analytics" size={21} />
          </span>
        </div>

        <div className="cp-kpi">
          <div>
            <small>เวลาตอบเฉลี่ย</small>
            <strong>{formatDurationThai(overallAvgSec)}</strong>
            <span className="cp-kpi-sub">คำนวณจากคำตอบที่ส่งแล้ว</span>
          </div>
          <span className="cp-kpi-icon" aria-hidden="true">
            <Icon name="clock" size={21} />
          </span>
        </div>

        <div className="cp-kpi">
          <div>
            <small style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
              รายการแจ้งเตือนคุณภาพ
              <InfoTip
                label="เกณฑ์ตรวจคุณภาพอัตโนมัติ"
                title="เกณฑ์ตรวจคุณภาพอัตโนมัติ"
                text={AUTOMATED_QUALITY_CRITERIA_COPY}
                align="end"
              />
            </small>
            <strong>
              {totalResponses > 0 ? totalFlagged.toLocaleString('th-TH') : '–'}
            </strong>
            <span className="cp-kpi-sub">
              {totalResponses > 0
                ? 'ตรวจคัดกรองอัตโนมัติจากคำตอบที่ส่งแล้ว'
                : 'ยังไม่มีคำตอบสำหรับประเมิน'}
            </span>
          </div>
          <span className="cp-kpi-icon" aria-hidden="true">
            <Icon name="privacy" size={21} />
          </span>
        </div>
      </div>

      {/* Per-Project Breakdown */}
      <section className="cp-card">
        <div className="cp-card-head">
          <div>
            <h2>สถิติแยกตามแบบสอบถาม</h2>
            <p>ติดตามความคืบหน้าของแต่ละแบบสอบถาม ดูคำตอบแบบนามแฝง และส่งออกข้อมูลได้ทันที</p>
          </div>
          <Link href="/my-surveys/create" className="cp-btn-primary">
            <Icon name="plus" size={16} /> สร้างแบบสอบถามใหม่
          </Link>
        </div>

        {projects.length === 0 ? (
          <div className="cp-empty">
            <DeeDee pose="sit" placement="empty" />
            <h3>ยังไม่มีข้อมูลสถิติ</h3>
            <p>เมื่อคุณสร้างแบบสอบถามและเริ่มเปิดรับคำตอบ ข้อมูลสถิติและความคืบหน้าจะแสดงที่นี่</p>
            <Link href="/my-surveys/create" className="cp-btn-primary">
              + สร้างแบบสอบถามแรก
            </Link>
          </div>
        ) : (
          <div className="cp-table-wrap">
            <table className="cp-table">
              <thead>
                <tr>
                  <th>ชื่อแบบสอบถาม</th>
                  <th>สถานะ</th>
                  <th>ความคืบหน้าคำตอบ</th>
                  <th>เวลาเฉลี่ย</th>
                  <th>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                      คุณภาพข้อมูล
                      <InfoTip
                        label="อธิบายเกณฑ์ประเมินคุณภาพข้อมูล"
                        title="เกณฑ์ประเมินคุณภาพข้อมูล"
                        text={AUTOMATED_QUALITY_CRITERIA_COPY}
                        align="end"
                      />
                    </span>
                  </th>
                  <th style={{ textAlign: 'right' }}>ส่งออกและดูผล</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((p) => {
                  const st = projectStatusMeta(p.status);
                  const quality = evaluateProjectQualityStatus(p);
                  const analyticsHref = `/my-surveys/${p.id}/analytics`;
                  const responsesHref = `/my-surveys/${p.id}/responses`;
                  const openingAnalytics = navPending && pendingTarget === analyticsHref;
                  const openingResponses = navPending && pendingTarget === responsesHref;
                  const pct =
                    p.quotaTarget > 0
                      ? Math.min(100, Math.round((p.quotaFilled / p.quotaTarget) * 100))
                      : 0;
                  return (
                    <tr key={p.id}>
                      <td>
                        <Link href={`/my-surveys/${p.id}`} className="cp-link-title">
                          {p.title}
                        </Link>
                        <div className="cp-hint">{p.categoryLabel}</div>
                      </td>
                      <td>
                        <span className={`cp-pill cp-pill-${st.tone}`}>{st.label}</span>
                      </td>
                      <td style={{ minWidth: 180 }}>
                        <div
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            fontSize: 13,
                            marginBottom: 5,
                            fontWeight: 600,
                          }}
                        >
                          <span>{p.totalResponses.toLocaleString('th-TH')} คำตอบ</span>
                          <span className="cp-hint">
                            {p.quotaTarget > 0 ? `${pct}% ของ ${p.quotaTarget}` : 'ยังไม่ตั้งโควตา'}
                          </span>
                        </div>
                        <div className="cp-bar-track">
                          <div
                            className="cp-bar-fill cp-bar-fill-mint"
                            style={{
                              transform: `scaleX(${Math.min(1, Math.max(0, pct / 100))})`,
                            }}
                          />
                        </div>
                      </td>
                      <td>{formatDurationThai(p.averageDurationSeconds)}</td>
                      <td>
                        <span
                          className={`cp-pill cp-pill-${quality.tone}`}
                          title={quality.detail}
                        >
                          {quality.label}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="cp-table-actions">
                          <button
                            type="button"
                            className="cp-btn-ghost"
                            disabled={navPending}
                            aria-busy={openingAnalytics || undefined}
                            onClick={() => openProjectRoute(analyticsHref)}
                          >
                            {openingAnalytics ? (
                              <>
                                <NavLoadingDots variant="inline" />
                                <span>กำลังเปิด...</span>
                              </>
                            ) : (
                              'วิเคราะห์รายข้อ'
                            )}
                          </button>
                          <button
                            type="button"
                            className="cp-btn-secondary"
                            disabled={navPending}
                            aria-busy={openingResponses || undefined}
                            onClick={() => openProjectRoute(responsesHref)}
                          >
                            {openingResponses ? (
                              <>
                                <NavLoadingDots variant="inline" />
                                <span>กำลังเปิดคำตอบ...</span>
                              </>
                            ) : (
                              'ดูคำตอบ'
                            )}
                          </button>
                          <a
                            href={`/api/v1/my-surveys/${p.id}/export?format=csv`}
                            className="cp-btn-secondary"
                          >
                            CSV
                          </a>
                          <a
                            href={`/api/v1/my-surveys/${p.id}/export?format=xlsx`}
                            className="cp-btn-secondary"
                          >
                            Excel
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
