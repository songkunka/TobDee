'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import { apiRequest } from '@/lib/api/client';
import type { PaymentGatewayMode, PaymentMethodType } from '@/modules/payment/readiness';
import type {
  ProjectRefundBlockingReason,
  ProjectRefundEligibilityResult,
  ProjectRefundRequestItem,
} from '@/modules/payment/refunds';
import {
  formatBaht,
  formatDateTimeThai,
  projectStatusMeta,
  type SemanticTone,
} from './collector-meta';
import './collector-pages.css';

export interface ProjectBudgetRow {
  id: string;
  title: string;
  status: string;
  availableSatang: number;
  reservedSatang: number;
  rewardSatang: number;
  feeSatang?: number;
  feeBps?: number;
  totalPerResponseSatang: number;
  quotaTarget: number;
  requiredSatang: number;
  inFlightResponseCount?: number;
  openRefundCount?: number;
}

export interface CollectorRefundSummaryItem extends ProjectRefundRequestItem {
  projectTitle: string;
}

export interface CollectorPaymentReadinessView {
  enabled: boolean;
  mode: PaymentGatewayMode;
  providerLabel: string | null;
  supportedMethods: PaymentMethodType[];
}

interface ProjectRefundDetailPayload {
  projectId: string;
  availableSatang: number;
  reservedSatang: number;
  inFlightResponseCount: number;
  eligibility: ProjectRefundEligibilityResult;
  requests: ProjectRefundRequestItem[];
  migrationPending?: boolean;
}

interface RefundCreatePayload {
  request: ProjectRefundRequestItem;
  replayed?: boolean;
}

const REFUND_STATUS_META: Record<string, { label: string; tone: SemanticTone }> = {
  REQUESTED: { label: 'รอตรวจสอบ', tone: 'warning' },
  APPROVED: { label: 'อนุมัติแล้ว', tone: 'info' },
  PROCESSING: { label: 'กำลังโอนคืน', tone: 'info' },
  COMPLETED: { label: 'คืนเงินสำเร็จ', tone: 'success' },
  REJECTED: { label: 'ไม่อนุมัติ', tone: 'danger' },
  CANCELLED: { label: 'ยกเลิกแล้ว', tone: 'neutral' },
};

const BLOCKING_REASON_COPY: Record<ProjectRefundBlockingReason, string> = {
  no_refundable_balance: 'ไม่มียอดงบประมาณพร้อมใช้สำหรับขอคืน',
  in_flight_responses_exist:
    'ยังมีคำตอบอยู่ระหว่างดำเนินการหรือรอตรวจสอบ กรุณารอให้กระบวนการตรวจสอบเสร็จสิ้นก่อนยื่นคำขอคืนงบ',
  active_refund_request_in_progress:
    'โครงการนี้มีคำขอคืนงบประมาณที่อยู่ระหว่างตรวจสอบหรือโอนคืนอยู่แล้ว',
  invalid_refund_amount: 'จำนวนเงินที่ขอคืนต้องมากกว่า 0 บาท และไม่เกินยอดพร้อมใช้คงเหลือ',
};

const PAYMENT_METHOD_LABELS: Record<PaymentMethodType, string> = {
  promptpay: 'PromptPay QR',
  card: 'บัตรเครดิต/เดบิต',
};

function refundStatusMeta(status: string) {
  return (
    REFUND_STATUS_META[status] ?? {
      label: status,
      tone: 'neutral' as SemanticTone,
    }
  );
}

function generateIdempotencyKey(projectId: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `refund-${projectId.slice(0, 8)}-${crypto.randomUUID()}`;
  }
  return `refund-${projectId.slice(0, 8)}-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function parseBahtInputToSatang(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned || !/^\d+(\.\d{1,2})?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return null;
  return Math.round(num * 100);
}

export function CollectorBillingClient({
  projects,
  refundRequests: initialRefundRequests = [],
  paymentReadiness,
}: {
  projects: ProjectBudgetRow[];
  refundRequests?: CollectorRefundSummaryItem[];
  paymentReadiness?: CollectorPaymentReadinessView;
}) {
  const [refundList, setRefundList] = useState<CollectorRefundSummaryItem[]>(
    initialRefundRequests,
  );
  const [openCountsByProject, setOpenCountsByProject] = useState<Record<string, number>>(
    () => {
      const map: Record<string, number> = {};
      for (const p of projects) {
        map[p.id] = p.openRefundCount ?? 0;
      }
      return map;
    },
  );
  const [pageBanner, setPageBanner] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);

  // Refund dialog state
  const [activeProject, setActiveProject] = useState<ProjectBudgetRow | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [detail, setDetail] = useState<ProjectRefundDetailPayload | null>(null);

  const [amountBaht, setAmountBaht] = useState('');
  const [reason, setReason] = useState('');
  const [destinationNote, setDestinationNote] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedRequest, setSubmittedRequest] = useState<ProjectRefundRequestItem | null>(
    null,
  );

  const dialogRef = useRef<HTMLDialogElement>(null);
  const triggerElRef = useRef<HTMLElement | null>(null);

  const totalAvailable = projects.reduce((s, p) => s + p.availableSatang, 0);
  const totalReserved = projects.reduce((s, p) => s + p.reservedSatang, 0);
  const totalRequired = projects.reduce((s, p) => s + p.requiredSatang, 0);

  const closeRefundModal = useCallback(() => {
    setActiveProject(null);
    setDetail(null);
    setDetailError(null);
    setSubmitError(null);
    setSubmittedRequest(null);
    setSubmitting(false);
    requestAnimationFrame(() => {
      triggerElRef.current?.focus();
    });
  }, []);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (activeProject && !dialog.open) {
      dialog.showModal();
    } else if (!activeProject && dialog.open) {
      dialog.close();
    }
  }, [activeProject]);

  async function openRefundModal(
    project: ProjectBudgetRow,
    triggerEl: HTMLElement | null,
  ) {
    triggerElRef.current = triggerEl;
    setActiveProject(project);
    setDetail(null);
    setDetailError(null);
    setSubmitError(null);
    setSubmittedRequest(null);
    setReason('');
    setDestinationNote('');
    setAmountBaht(
      project.availableSatang > 0 ? (project.availableSatang / 100).toFixed(2) : '',
    );
    setIdempotencyKey(generateIdempotencyKey(project.id));
    setDetailLoading(true);

    const res = await apiRequest<ProjectRefundDetailPayload>(
      `/api/v1/my-surveys/${project.id}/refund`,
    );
    setDetailLoading(false);

    if (!res.ok) {
      setDetailError('ไม่สามารถโหลดข้อมูลยอดงบที่ขอคืนได้ กรุณาลองใหม่อีกครั้ง');
      return;
    }

    setDetail(res.data);
    if (res.data.eligibility.maxRefundableSatang > 0) {
      setAmountBaht((res.data.eligibility.maxRefundableSatang / 100).toFixed(2));
    }
  }

  async function handleRefundSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!activeProject || !detail || !detail.eligibility.eligible) return;

    const amountSatang = parseBahtInputToSatang(amountBaht);
    if (
      amountSatang === null ||
      amountSatang <= 0 ||
      amountSatang > detail.eligibility.maxRefundableSatang
    ) {
      setSubmitError(
        `กรุณาระบุจำนวนเงินให้ถูกต้อง (ไม่เกิน ${formatBaht(detail.eligibility.maxRefundableSatang)})`,
      );
      return;
    }

    const trimmedReason = reason.trim();
    if (trimmedReason.length < 5) {
      setSubmitError('กรุณาระบุเหตุผลการขอคืนงบประมาณอย่างน้อย 5 ตัวอักษร');
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    const keyToUse = idempotencyKey || generateIdempotencyKey(activeProject.id);
    const res = await apiRequest<RefundCreatePayload>(
      `/api/v1/my-surveys/${activeProject.id}/refund`,
      {
        method: 'POST',
        headers: {
          'Idempotency-Key': keyToUse,
        },
        body: JSON.stringify({
          amount_satang: amountSatang,
          reason: trimmedReason,
          destination_note: destinationNote.trim() || null,
        }),
      },
    );
    setSubmitting(false);

    if (!res.ok) {
      const details = res.error.details as
        | {
            reason?: string;
            blockingReasons?: ProjectRefundBlockingReason[];
          }
        | undefined;
      if (details?.reason === 'refund_table_migration_pending') {
        setSubmitError(
          'ระบบบันทึกคำขอคืนงบประมาณอยู่ระหว่างปรับปรุงฐานข้อมูล กรุณาลองใหม่อีกครั้งในภายหลัง',
        );
      } else if (
        Array.isArray(details?.blockingReasons) &&
        details.blockingReasons.length > 0
      ) {
        setSubmitError(
          details.blockingReasons
            .map((code) => BLOCKING_REASON_COPY[code] ?? code)
            .join(' · '),
        );
      } else {
        setSubmitError('ไม่สามารถส่งคำขอคืนงบประมาณได้ กรุณาตรวจสอบข้อมูลและลองใหม่อีกครั้ง');
      }
      return;
    }

    const created = res.data.request;
    setSubmittedRequest(created);
    setDetail((prev) => {
      if (!prev) return prev;
      const alreadyListed = prev.requests.some((r) => r.id === created.id);
      return {
        ...prev,
        eligibility: {
          eligible: false,
          maxRefundableSatang: 0,
          blockingReasons: ['active_refund_request_in_progress'],
        },
        requests: alreadyListed ? prev.requests : [created, ...prev.requests],
      };
    });
    setRefundList((prev) => {
      if (prev.some((r) => r.id === created.id)) return prev;
      return [
        {
          ...created,
          projectTitle: activeProject.title,
        },
        ...prev,
      ];
    });
    setOpenCountsByProject((prev) => ({
      ...prev,
      [activeProject.id]: (prev[activeProject.id] ?? 0) + 1,
    }));
    setPageBanner({
      tone: 'success',
      text: `ส่งคำขอคืนงบประมาณจำนวน ${formatBaht(created.amountSatang)} สำหรับโครงการ "${activeProject.title}" เรียบร้อยแล้ว`,
    });
  }

  return (
    <div className="cp-view">
      {/* KPI Strip */}
      <div className="cp-kpis cp-kpis-3">
        <div className="cp-kpi cp-kpi-accent">
          <div>
            <small>ยอดงบประมาณพร้อมใช้รวม</small>
            <strong>{formatBaht(totalAvailable)}</strong>
            <span className="cp-kpi-sub">แยกกระเป๋าตามรายโครงการ</span>
          </div>
          <span className="cp-kpi-icon" aria-hidden="true">
            <Icon name="wallet" size={21} />
          </span>
        </div>

        <div className="cp-kpi">
          <div>
            <small>งบประมาณที่กันไว้สำหรับผู้ตอบ</small>
            <strong>{formatBaht(totalReserved)}</strong>
            <span className="cp-kpi-sub">ล็อกไว้จ่ายเมื่อคำตอบผ่านเกณฑ์</span>
          </div>
          <span className="cp-kpi-icon cp-kpi-icon-mint" aria-hidden="true">
            <Icon name="privacy" size={21} />
          </span>
        </div>

        <div className="cp-kpi">
          <div>
            <small>งบประมาณตามโควตาที่ตั้งไว้</small>
            <strong>{formatBaht(totalRequired)}</strong>
            <span className="cp-kpi-sub">รวมค่าตอบแทนและค่าบริการแพลตฟอร์ม</span>
          </div>
          <span className="cp-kpi-icon" aria-hidden="true">
            <Icon name="analytics" size={21} />
          </span>
        </div>
      </div>

      {pageBanner && (
        <div
          className={`cp-notice ${
            pageBanner.tone === 'success' ? 'cp-notice-success' : 'cp-notice-error'
          }`}
          role={pageBanner.tone === 'error' ? 'alert' : 'status'}
        >
          {pageBanner.text}
        </div>
      )}

      {/* How Project Budget Works */}
      <section className="cp-card">
        <div className="cp-card-head">
          <div>
            <h2>ระบบจัดการงบประมาณแยกตามแบบสอบถาม</h2>
            <p>
              ควบคุมต้นทุนการเก็บข้อมูลได้แม่นยำตามจำนวนผู้ตอบและรางวัลที่คุณกำหนด
              {paymentReadiness?.enabled && paymentReadiness.providerLabel
                ? ` · ช่องทางชำระเงินที่เชื่อมต่อ: ${paymentReadiness.providerLabel} (${paymentReadiness.supportedMethods
                    .map((m) => PAYMENT_METHOD_LABELS[m] ?? m)
                    .join(' / ')})`
                : ''}
            </p>
          </div>
          <Link href="/refund" className="cp-btn-ghost" style={{ minHeight: 44 }}>
            นโยบายการคืนเงิน
          </Link>
        </div>
        <div className="cp-steps">
          <div className="cp-step">
            <span className="cp-step-num">1</span>
            <h3>แยกงบรางวัลและค่าบริการชัดเจน</h3>
            <p>
              งบรางวัลส่งต่อให้ผู้ตอบเต็มจำนวน ค่าบริการแพลตฟอร์มคำนวณแยกบรรทัดและแสดงยอดสุทธิก่อนยืนยันทุกครั้ง
            </p>
          </div>
          <div className="cp-step">
            <span className="cp-step-num">2</span>
            <h3>เติมงบเข้าโครงการ</h3>
            <p>
              งบประมาณถูกแยกบัญชีรายโครงการอย่างชัดเจน ไม่ปะปนกับโครงการอื่นหรือกระเป๋าผู้ตอบ
            </p>
          </div>
          <div className="cp-step">
            <span className="cp-step-num">3</span>
            <h3>กันงบและจ่ายเมื่อผ่านเกณฑ์</h3>
            <p>
              เมื่อเผยแพร่ ระบบจะกันงบตามโควตาและโอนรางวัลให้ผู้ตอบเฉพาะคำตอบที่ครบถ้วนผ่านเกณฑ์คุณภาพ
            </p>
          </div>
        </div>
      </section>

      {/* Per-Project Wallets */}
      <section className="cp-card">
        <div className="cp-card-head">
          <div>
            <h2>งบประมาณแยกตามแบบสอบถาม</h2>
            <p>เลือกแบบสอบถามเพื่อปรับโควตา ค่าตอบแทน เติมงบประมาณ หรือขอคืนงบคงเหลือ</p>
          </div>
        </div>

        {projects.length === 0 ? (
          <div className="cp-empty">
            <span className="cp-empty-icon" aria-hidden="true">
              <Icon name="wallet" size={26} />
            </span>
            <h3>ยังไม่มีโครงการในระบบ</h3>
            <p>สร้างแบบสอบถามแรกของคุณเพื่อตั้งค่างบประมาณและเริ่มเก็บข้อมูล</p>
            <Link href="/my-surveys/create" className="cp-btn-primary">
              + สร้างแบบสอบถามใหม่
            </Link>
          </div>
        ) : (
          <div className="cp-table-wrap">
            <table className="cp-table">
              <thead>
                <tr>
                  <th>แบบสอบถาม</th>
                  <th>สถานะ</th>
                  <th>รางวัล / โควตา</th>
                  <th>งบที่ต้องใช้</th>
                  <th>พร้อมใช้ / กันไว้</th>
                  <th style={{ textAlign: 'right' }}>จัดการงบ</th>
                </tr>
              </thead>
              <tbody>
                {projects.map((p) => {
                  const st = projectStatusMeta(p.status);
                  const shortfall = Math.max(
                    0,
                    p.requiredSatang - p.availableSatang - p.reservedSatang,
                  );
                  const inFlightCount = p.inFlightResponseCount ?? 0;
                  const openRefundCount = openCountsByProject[p.id] ?? p.openRefundCount ?? 0;
                  const hasAvailable = p.availableSatang > 0;
                  const refundTooltip = !hasAvailable
                    ? p.reservedSatang > 0
                      ? 'งบประมาณถูกกันไว้สำหรับคำตอบที่เปิดรับอยู่ ยังไม่มียอดพร้อมใช้สำหรับขอคืน'
                      : 'ไม่มียอดงบประมาณพร้อมใช้สำหรับขอคืน'
                    : inFlightCount > 0
                      ? `มีคำตอบอยู่ระหว่างดำเนินการ ${inFlightCount.toLocaleString('th-TH')} รายการ คลิกเพื่อดูรายละเอียดเงื่อนไข`
                      : openRefundCount > 0
                        ? 'มีคำขอคืนงบประมาณอยู่ระหว่างดำเนินการ คลิกเพื่อติดตามสถานะ'
                        : 'ยื่นคำขอคืนงบประมาณพร้อมใช้คงเหลือของโครงการนี้';

                  return (
                    <tr key={p.id}>
                      <td>
                        <Link href={`/my-surveys/${p.id}`} className="cp-link-title">
                          {p.title}
                        </Link>
                      </td>
                      <td>
                        <span className={`cp-pill cp-pill-${st.tone}`}>{st.label}</span>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{formatBaht(p.rewardSatang)} / คน</div>
                        <div className="cp-hint">
                          {p.quotaTarget > 0
                            ? `โควตา ${p.quotaTarget.toLocaleString('th-TH')} คน`
                            : 'ยังไม่กำหนดโควตา'}
                        </div>
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>
                          {p.requiredSatang > 0 ? formatBaht(p.requiredSatang) : '–'}
                        </div>
                        {p.quotaTarget > 0 && (
                          <div className="cp-hint">
                            รางวัล {formatBaht(p.rewardSatang * p.quotaTarget)} · ค่าบริการ{' '}
                            {formatBaht((p.feeSatang ?? 0) * p.quotaTarget)}
                          </div>
                        )}
                        {shortfall > 0 && p.status !== 'PUBLISHED' && (
                          <div className="cp-hint" style={{ color: 'var(--td-emerald-ink)' }}>
                            ยังขาด {formatBaht(shortfall)}
                          </div>
                        )}
                      </td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{formatBaht(p.availableSatang)}</div>
                        <div className="cp-hint">กันไว้ {formatBaht(p.reservedSatang)}</div>
                        {inFlightCount > 0 && (
                          <div className="cp-hint">
                            คำตอบระหว่างดำเนินการ {inFlightCount.toLocaleString('th-TH')} รายการ
                          </div>
                        )}
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="cp-table-actions">
                          {hasAvailable ? (
                            <button
                              type="button"
                              className="cp-btn-secondary"
                              style={{ minHeight: 44 }}
                              title={refundTooltip}
                              onClick={(e) => void openRefundModal(p, e.currentTarget)}
                            >
                              ขอคืนงบคงเหลือ
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="cp-btn-secondary"
                              style={{ minHeight: 44 }}
                              disabled
                              title={refundTooltip}
                              aria-label={`ขอคืนงบคงเหลือ (${refundTooltip})`}
                            >
                              ขอคืนงบคงเหลือ
                            </button>
                          )}
                          <Link
                            href={`/my-surveys/${p.id}/settings#budget`}
                            className="cp-btn-ghost"
                            style={{ minHeight: 44 }}
                          >
                            จัดการงบประมาณ <Icon name="arrow" size={14} />
                          </Link>
                        </div>
                        {!hasAvailable && (
                          <div className="cp-hint" style={{ marginTop: 4 }}>
                            {p.reservedSatang > 0
                              ? 'งบถูกกันไว้สำหรับผู้ตอบ'
                              : 'ไม่มียอดพร้อมใช้'}
                          </div>
                        )}
                        {hasAvailable && openRefundCount > 0 && (
                          <div className="cp-hint" style={{ marginTop: 4 }}>
                            มีคำขอคืนงบอยู่ระหว่างดำเนินการ
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Submitted Refund Requests Summary */}
      {refundList.length > 0 && (
        <section className="cp-card">
          <div className="cp-card-head">
            <div>
              <h2>ประวัติคำขอคืนงบประมาณโครงการ</h2>
              <p>ติดตามสถานะคำขอคืนงบประมาณที่ยื่นไว้ทั้งหมด</p>
            </div>
            <Link href="/refund" className="cp-btn-ghost" style={{ minHeight: 44 }}>
              ดูนโยบายการคืนเงิน
            </Link>
          </div>
          <div className="cp-table-wrap">
            <table className="cp-table">
              <thead>
                <tr>
                  <th>โครงการ</th>
                  <th>จำนวนเงินขอคืน</th>
                  <th>เหตุผล / ช่องทางรับเงิน</th>
                  <th>สถานะ</th>
                  <th>วันที่ยื่นคำขอ</th>
                  <th>หมายเลขอ้างอิง / หมายเหตุ</th>
                </tr>
              </thead>
              <tbody>
                {refundList.map((rf) => {
                  const st = refundStatusMeta(rf.status);
                  return (
                    <tr key={rf.id}>
                      <td>
                        <Link
                          href={`/my-surveys/${rf.projectId}`}
                          className="cp-link-title"
                        >
                          {rf.projectTitle}
                        </Link>
                      </td>
                      <td style={{ fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>
                        {formatBaht(rf.amountSatang)}
                      </td>
                      <td>
                        <div>{rf.reason}</div>
                        {rf.destinationNote && (
                          <div className="cp-hint">ช่องทาง: {rf.destinationNote}</div>
                        )}
                      </td>
                      <td>
                        <span className={`cp-pill cp-pill-${st.tone}`}>{st.label}</span>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {formatDateTimeThai(rf.createdAt)}
                      </td>
                      <td>
                        {rf.transferRef ? (
                          <div>อ้างอิงโอนคืน: {rf.transferRef}</div>
                        ) : rf.rejectionReason ? (
                          <div className="cp-hint">{rf.rejectionReason}</div>
                        ) : (
                          <span className="cp-hint">–</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Accessible Native Refund Request Dialog */}
      <dialog
        ref={dialogRef}
        className="cp-dialog"
        aria-labelledby="billing-refund-dialog-title"
        onCancel={(e) => {
          e.preventDefault();
          closeRefundModal();
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current) {
            closeRefundModal();
          }
        }}
      >
        {activeProject && (
          <div className="cp-dialog-inner">
            <div className="cp-dialog-head">
              <div>
                <h2
                  id="billing-refund-dialog-title"
                  style={{ margin: 0, fontSize: '1.05rem', color: 'var(--td-ink)' }}
                >
                  ขอคืนงบประมาณคงเหลือ
                </h2>
                <p className="cp-hint" style={{ margin: '3px 0 0' }}>
                  {activeProject.title}
                </p>
              </div>
              <button
                type="button"
                className="cp-btn-secondary"
                style={{ minHeight: 44 }}
                onClick={closeRefundModal}
              >
                ปิด
              </button>
            </div>

            <div className="cp-dialog-body">
              {detailLoading ? (
                <div className="cp-empty" style={{ padding: '24px 12px' }}>
                  <p style={{ margin: 0 }}>กำลังตรวจสอบยอดงบประมาณที่ขอคืนได้…</p>
                </div>
              ) : detailError ? (
                <div className="cp-notice cp-notice-error" role="alert">
                  {detailError}
                </div>
              ) : detail ? (
                <>
                  {/* Live Balance Overview */}
                  <div
                    style={{
                      background: 'var(--td-canvas)',
                      border: '1px solid var(--td-line)',
                      borderRadius: 14,
                      padding: '14px 16px',
                    }}
                  >
                    <dl className="cp-dl">
                      <div>
                        <dt>ยอดพร้อมใช้คงเหลือ</dt>
                        <dd style={{ fontVariantNumeric: 'tabular-nums', fontWeight: 700 }}>
                          {formatBaht(detail.availableSatang)}
                        </dd>
                      </div>
                      <div>
                        <dt>งบที่กันไว้สำหรับผู้ตอบ</dt>
                        <dd style={{ fontVariantNumeric: 'tabular-nums' }}>
                          {formatBaht(detail.reservedSatang)}
                        </dd>
                      </div>
                      <div>
                        <dt>คำตอบที่อยู่ระหว่างดำเนินการ</dt>
                        <dd style={{ fontVariantNumeric: 'tabular-nums' }}>
                          {detail.inFlightResponseCount.toLocaleString('th-TH')} รายการ
                        </dd>
                      </div>
                      <div>
                        <dt>ยอดสูงสุดที่ขอคืนได้ขณะนี้</dt>
                        <dd
                          style={{
                            fontVariantNumeric: 'tabular-nums',
                            fontWeight: 700,
                            color: 'var(--td-emerald-ink)',
                          }}
                        >
                          {formatBaht(detail.eligibility.maxRefundableSatang)}
                        </dd>
                      </div>
                    </dl>
                  </div>

                  {/* Confirmation Banner after Submission */}
                  {submittedRequest && (
                    <div className="cp-notice cp-notice-success" role="status">
                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                        }}
                      >
                        <strong>
                          บันทึกคำขอคืนงบประมาณจำนวน{' '}
                          {formatBaht(submittedRequest.amountSatang)} เรียบร้อยแล้ว
                        </strong>
                        <span
                          className={`cp-pill cp-pill-${refundStatusMeta(submittedRequest.status).tone}`}
                        >
                          {refundStatusMeta(submittedRequest.status).label}
                        </span>
                      </div>
                      <p className="cp-hint" style={{ margin: '6px 0 0' }}>
                        ทีมการเงินจะตรวจสอบและดำเนินการโอนคืนตามรอบระยะเวลาในนโยบายการคืนเงิน
                      </p>
                    </div>
                  )}

                  {/* Blocking Reasons (when ineligible and not just submitted) */}
                  {detail.migrationPending ? (
                    <div className="cp-notice cp-notice-error" role="alert">
                      ระบบบันทึกคำขอคืนงบประมาณอยู่ระหว่างการปรับปรุงฐานข้อมูล กรุณาลองใหม่อีกครั้งในภายหลัง
                    </div>
                  ) : (
                    !detail.eligibility.eligible &&
                    !submittedRequest &&
                    detail.eligibility.blockingReasons.length > 0 && (
                      <div className="cp-notice cp-notice-error" role="alert">
                        <strong>ยังไม่สามารถยื่นคำขอคืนงบได้ในขณะนี้</strong>
                        <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                          {detail.eligibility.blockingReasons.map((code) => (
                            <li key={code}>{BLOCKING_REASON_COPY[code] ?? code}</li>
                          ))}
                        </ul>
                      </div>
                    )
                  )}

                  {/* Refund Submission Form */}
                  {detail.eligibility.eligible && !detail.migrationPending && (
                    <form
                      onSubmit={handleRefundSubmit}
                      style={{ display: 'grid', gap: 14 }}
                    >
                      <div className="cp-field">
                        <div
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 8,
                          }}
                        >
                          <label htmlFor="billing-refund-amount">
                            จำนวนเงินที่ต้องการขอคืน (บาท)
                          </label>
                          <button
                            type="button"
                            className="cp-btn-ghost"
                            style={{ minHeight: 36, padding: '0 10px', fontSize: 12.5 }}
                            disabled={submitting}
                            onClick={() => {
                              setAmountBaht(
                                (detail.eligibility.maxRefundableSatang / 100).toFixed(2),
                              );
                              setIdempotencyKey(generateIdempotencyKey(activeProject.id));
                            }}
                          >
                            เต็มจำนวน ({formatBaht(detail.eligibility.maxRefundableSatang)})
                          </button>
                        </div>
                        <input
                          id="billing-refund-amount"
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          min="0.01"
                          max={(detail.eligibility.maxRefundableSatang / 100).toFixed(2)}
                          required
                          disabled={submitting}
                          value={amountBaht}
                          onChange={(e) => {
                            setAmountBaht(e.target.value);
                            setIdempotencyKey(generateIdempotencyKey(activeProject.id));
                          }}
                        />
                        <span className="cp-hint">
                          ระบบคำนวณยอดคืนจากงบประมาณพร้อมใช้คงเหลือเท่านั้น ไม่รวมงบที่กันไว้จ่ายรางวัลผู้ตอบ
                        </span>
                      </div>

                      <div className="cp-field">
                        <label htmlFor="billing-refund-reason">เหตุผลการขอคืนงบประมาณ</label>
                        <textarea
                          id="billing-refund-reason"
                          rows={3}
                          required
                          minLength={5}
                          maxLength={500}
                          disabled={submitting}
                          value={reason}
                          placeholder="เช่น ปิดรับคำตอบแล้วและต้องการขอคืนงบประมาณส่วนที่เหลือ"
                          onChange={(e) => {
                            setReason(e.target.value);
                            setIdempotencyKey(generateIdempotencyKey(activeProject.id));
                          }}
                        />
                      </div>

                      <div className="cp-field">
                        <label htmlFor="billing-refund-dest">
                          ช่องทางรับเงินคืน / หมายเหตุเพิ่มเติม (ไม่บังคับ)
                        </label>
                        <input
                          id="billing-refund-dest"
                          type="text"
                          maxLength={200}
                          disabled={submitting}
                          value={destinationNote}
                          placeholder="เช่น ชื่อธนาคาร เลขบัญชี หรือพร้อมเพย์สำหรับรับเงินคืน"
                          onChange={(e) => {
                            setDestinationNote(e.target.value);
                            setIdempotencyKey(generateIdempotencyKey(activeProject.id));
                          }}
                        />
                      </div>

                      {submitError && (
                        <div className="cp-notice cp-notice-error" role="alert">
                          {submitError}
                        </div>
                      )}

                      <div className="cp-flag-actions">
                        <button
                          type="submit"
                          className="cp-btn-primary"
                          style={{ minHeight: 44 }}
                          disabled={submitting || reason.trim().length < 5}
                        >
                          {submitting ? 'กำลังส่งคำขอ…' : 'ยืนยันส่งคำขอคืนงบประมาณ'}
                        </button>
                        <button
                          type="button"
                          className="cp-btn-secondary"
                          style={{ minHeight: 44 }}
                          disabled={submitting}
                          onClick={closeRefundModal}
                        >
                          ยกเลิก
                        </button>
                      </div>
                    </form>
                  )}

                  {/* Project's Previous Refund Requests */}
                  {detail.requests.length > 0 && (
                    <div
                      style={{
                        borderTop: '1px solid var(--td-line)',
                        paddingTop: 14,
                        display: 'grid',
                        gap: 10,
                      }}
                    >
                      <h3
                        style={{
                          margin: 0,
                          fontSize: '0.92rem',
                          fontWeight: 700,
                          color: 'var(--td-ink)',
                        }}
                      >
                        ประวัติคำขอคืนงบของโครงการนี้ ({detail.requests.length})
                      </h3>
                      {detail.requests.map((req) => {
                        const st = refundStatusMeta(req.status);
                        return (
                          <div
                            key={req.id}
                            style={{
                              border: '1px solid var(--td-line)',
                              borderRadius: 12,
                              padding: '12px 14px',
                              background: 'var(--td-canvas)',
                              display: 'grid',
                              gap: 4,
                            }}
                          >
                            <div
                              style={{
                                display: 'flex',
                                flexWrap: 'wrap',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 8,
                              }}
                            >
                              <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
                                {formatBaht(req.amountSatang)}
                              </strong>
                              <span className={`cp-pill cp-pill-${st.tone}`}>
                                {st.label}
                              </span>
                            </div>
                            <div style={{ fontSize: 13.5, color: 'var(--td-ink)' }}>
                              {req.reason}
                            </div>
                            {req.destinationNote && (
                              <div className="cp-hint">ช่องทาง: {req.destinationNote}</div>
                            )}
                            {req.transferRef && (
                              <div className="cp-hint">
                                อ้างอิงการโอนคืน: {req.transferRef}
                              </div>
                            )}
                            {req.rejectionReason && (
                              <div className="cp-hint">
                                เหตุผลที่ไม่อนุมัติ: {req.rejectionReason}
                              </div>
                            )}
                            <div className="cp-hint">
                              ยื่นคำขอเมื่อ {formatDateTimeThai(req.createdAt)}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: 8,
                      paddingTop: 6,
                    }}
                  >
                    <Link
                      href="/refund"
                      className="cp-summary-edit-link"
                      style={{ minHeight: 44, display: 'inline-flex', alignItems: 'center' }}
                    >
                      อ่านเงื่อนไขและนโยบายการคืนเงิน
                    </Link>
                    {(!detail.eligibility.eligible || submittedRequest) && (
                      <button
                        type="button"
                        className="cp-btn-secondary"
                        style={{ minHeight: 44 }}
                        onClick={closeRefundModal}
                      >
                        ปิดหน้าต่าง
                      </button>
                    )}
                  </div>
                </>
              ) : null}
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
