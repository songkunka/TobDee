'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { apiRequest } from '@/lib/api/client';
import {
  QUALITY_FLAG_OPTIONS,
  categoryLabel,
  formatBaht,
  formatDateTimeThai,
  formatDurationThai,
  projectStatusMeta,
  qualityFlagLabel,
  responseStatusMeta,
} from '@/components/surveys/collector-meta';
import '@/components/surveys/collector-pages.css';
import './admin.css';

type QueueTab =
  | 'projects'
  | 'ethicsDocs'
  | 'responses'
  | 'withdrawals'
  | 'refunds'
  | 'erasureRequests';

interface AdminProjectItem {
  id: string;
  ownerId: string;
  ownerName: string;
  isOwnProject: boolean;
  title: string;
  category: string;
  status: string;
  riskLevel: string;
  requiresEthicsApproval: boolean;
  updatedAt: string;
  latestVersionId: string | null;
  latestVersionNumber: number | null;
  latestVersionStatus: string | null;
  latestVersionLocked: boolean;
  rewardSatang: number;
  totalTarget: number;
  questionCount: number;
}

interface AdminEthicsDocItem {
  id: string;
  projectId: string;
  projectTitle: string;
  projectCategory: string;
  projectStatus: string;
  docType: string;
  institution: string | null;
  referenceNumber: string | null;
  approvalDate: string | null;
  expiryDate: string | null;
  mimeType: string;
  sizeBytes: number;
  uploadedByName: string;
  isOwnUpload: boolean;
  status: string;
  createdAt: string;
}

interface AdminResponseItem {
  id: string;
  projectId: string | null;
  projectTitle: string;
  isOwnProject: boolean;
  status: string;
  durationSeconds: number | null;
  submittedAt: string | null;
  appealDeadlineAt: string | null;
  rewardSatang: number;
  flags: Array<{
    id: string;
    reasonCode: string;
    raisedBy: string;
    note: string | null;
    status: string;
    createdAt: string;
  }>;
  appeals: Array<{
    id: string;
    statement: string;
    status: string;
    createdAt: string;
  }>;
  answers: Array<{
    questionId: string;
    questionText: string;
    answerDisplay: string;
  }>;
}

interface AdminWithdrawalItem {
  id: string;
  userId: string;
  displayName: string;
  isOwnRequest: boolean;
  amountSatang: number;
  feeSatang: number;
  status: string;
  failureReason: string | null;
  createdAt: string;
  updatedAt: string;
}

interface AdminRefundItem {
  id: string;
  projectId: string;
  projectTitle: string;
  projectStatus: string;
  requesterUserId: string;
  requesterName: string;
  isOwnRequest: boolean;
  amountSatang: number;
  status: string;
  reason: string;
  destinationNote: string | null;
  transferRef: string | null;
  rejectionReason: string | null;
  createdAt: string;
  updatedAt: string;
}

interface AdminErasureItem {
  id: string;
  userId: string;
  displayName: string;
  isOwnRequest: boolean;
  status: string;
  blockingReasons: string[];
  notes: string | null;
  createdAt: string;
  updatedAt: string;
}

interface AdminQueuesPayload {
  viewerRoles: string[];
  capabilities: {
    projects: boolean;
    ethicsDocs: boolean;
    responses: boolean;
    withdrawals: boolean;
    refunds: boolean;
    erasureRequests: boolean;
    lifecycleTrigger: boolean;
  };
  counts: {
    projects: number;
    ethicsDocs: number;
    responses: number;
    withdrawals: number;
    refundRequests: number;
    erasureRequests: number;
  };
  projects: AdminProjectItem[];
  ethicsDocs: AdminEthicsDocItem[];
  responses: AdminResponseItem[];
  withdrawals: AdminWithdrawalItem[];
  refundRequests: AdminRefundItem[];
  erasureRequests: AdminErasureItem[];
}

interface LifecycleRunSummary {
  expiredReservationsReleased: number;
  autoApprovedCount: number;
  autoFinalizedCount: number;
  ranAt: string;
}

const ROLE_LABELS: Record<string, string> = {
  admin: 'ผู้ดูแลระบบ',
  reviewer: 'ผู้ตรวจสอบเนื้อหา',
  ethics_reviewer: 'ผู้ตรวจจริยธรรมการวิจัย',
  finance_operator: 'ฝ่ายการเงินและการจ่ายเงิน',
};

const WITHDRAWAL_STATUS_META: Record<string, { label: string; tone: string }> = {
  REQUESTED: { label: 'รอรับเรื่อง', tone: 'warning' },
  RISK_CHECK: { label: 'รอตรวจความเสี่ยง', tone: 'warning' },
  PROCESSING: { label: 'กำลังดำเนินการโอน', tone: 'info' },
  COMPLETED: { label: 'โอนสำเร็จแล้ว', tone: 'success' },
  FAILED: { label: 'โอนไม่สำเร็จ', tone: 'danger' },
};

const REFUND_STATUS_META: Record<string, { label: string; tone: string }> = {
  REQUESTED: { label: 'รอตรวจสอบ', tone: 'warning' },
  APPROVED: { label: 'อนุมัติแล้ว', tone: 'info' },
  PROCESSING: { label: 'กำลังโอนคืน', tone: 'info' },
  COMPLETED: { label: 'คืนเงินสำเร็จ', tone: 'success' },
  REJECTED: { label: 'ไม่อนุมัติ', tone: 'danger' },
  CANCELLED: { label: 'ยกเลิกแล้ว', tone: 'neutral' },
};

const ERASURE_STATUS_META: Record<string, { label: string; tone: string }> = {
  REQUESTED: { label: 'พร้อมดำเนินการ', tone: 'info' },
  PENDING_OBLIGATIONS: { label: 'ติดภาระค้างชำระ/ตรวจสอบ', tone: 'warning' },
  IN_PROGRESS: { label: 'กำลังประมวลผล', tone: 'info' },
};

const BLOCKING_REASON_LABELS: Record<string, string> = {
  pending_review_rewards: 'มีคำตอบรอตรวจสอบรางวัล',
  under_review_responses: 'มีคำตอบอยู่ระหว่างตรวจคุณภาพ',
  open_appeals: 'มีคำร้องอุทธรณ์ที่ยังพิจารณาไม่เสร็จ',
  active_withdrawals: 'มีคำขอถอนเงินที่อยู่ระหว่างดำเนินการ',
};

const DOC_TYPE_LABELS: Record<string, string> = {
  ec_irb_certificate: 'ใบรับรองจริยธรรมการวิจัย (EC/IRB)',
  exemption_letter: 'หนังสือยกเว้นการพิจารณาจริยธรรม',
  institutional_approval: 'หนังสืออนุญาตจากหน่วยงาน/สถาบัน',
};

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function AdminConsoleClient({ initialRoles }: { initialRoles: string[] }) {
  const [data, setData] = useState<AdminQueuesPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<QueueTab>('projects');
  const [banner, setBanner] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
  const [lifecycleBusy, setLifecycleBusy] = useState(false);

  // Active review modal states (only one dialog open at a time)
  const [projectTarget, setProjectTarget] = useState<AdminProjectItem | null>(null);
  const [projectDecision, setProjectDecision] = useState<'APPROVED_FOR_PLATFORM' | 'NEEDS_REVISION' | 'REJECTED'>('APPROVED_FOR_PLATFORM');
  const [projectReason, setProjectReason] = useState('');

  const [ethicsTarget, setEthicsTarget] = useState<AdminEthicsDocItem | null>(null);
  const [ethicsDecision, setEthicsDecision] = useState<'VERIFIED' | 'NEEDS_REVISION' | 'REJECTED'>('VERIFIED');
  const [ethicsReason, setEthicsReason] = useState('');
  const [ethicsExpiry, setEthicsExpiry] = useState('');

  const [responseTarget, setResponseTarget] = useState<AdminResponseItem | null>(null);
  const [responseDecision, setResponseDecision] = useState<'APPROVE' | 'REJECT_APPEALABLE' | 'REJECT_FINAL'>('APPROVE');
  const [responseReasonCode, setResponseReasonCode] = useState<string>(QUALITY_FLAG_OPTIONS[0].value);
  const [responseNote, setResponseNote] = useState('');

  const [withdrawalTarget, setWithdrawalTarget] = useState<AdminWithdrawalItem | null>(null);
  const [withdrawalDecision, setWithdrawalDecision] = useState<'COMPLETE' | 'FAIL'>('COMPLETE');
  const [transferRef, setTransferRef] = useState('');
  const [failureReason, setFailureReason] = useState('');

  const [refundTarget, setRefundTarget] = useState<AdminRefundItem | null>(null);
  const [refundAction, setRefundAction] = useState<'approve' | 'complete' | 'reject'>('approve');
  const [refundTransferRef, setRefundTransferRef] = useState('');
  const [refundRejectionReason, setRefundRejectionReason] = useState('');

  const [erasureTarget, setErasureTarget] = useState<AdminErasureItem | null>(null);
  const [erasureNote, setErasureNote] = useState('');
  const [erasureConfirmed, setErasureConfirmed] = useState(false);

  const [actionBusy, setActionBusy] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  const loadQueues = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const res = await apiRequest<AdminQueuesPayload>('/api/v1/admin/queues');
    if (res.ok) {
      setData(res.data);
      const caps = res.data.capabilities;
      setActiveTab((prev) => {
        if (caps[prev]) return prev;
        const firstAllowed = (
          [
            'projects',
            'ethicsDocs',
            'responses',
            'withdrawals',
            'refunds',
            'erasureRequests',
          ] as QueueTab[]
        ).find((k) => caps[k]);
        return firstAllowed ?? 'projects';
      });
    } else {
      setLoadError('ไม่สามารถโหลดข้อมูลคิวงานได้ กรุณาลองรีเฟรชอีกครั้ง');
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadQueues();
  }, [loadQueues]);

  const anyDialogOpen = Boolean(
    projectTarget ||
      ethicsTarget ||
      responseTarget ||
      withdrawalTarget ||
      refundTarget ||
      erasureTarget,
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (anyDialogOpen && !dialog.open) dialog.showModal();
    if (!anyDialogOpen && dialog.open) dialog.close();
  }, [anyDialogOpen]);

  function closeDialogs() {
    setProjectTarget(null);
    setEthicsTarget(null);
    setResponseTarget(null);
    setWithdrawalTarget(null);
    setRefundTarget(null);
    setErasureTarget(null);
    setModalError(null);
  }

  const visibleTabs = useMemo(() => {
    const caps = data?.capabilities;
    const all: Array<{ key: QueueTab; label: string; allowed: boolean }> = [
      { key: 'projects', label: 'โครงการรออนุมัติ', allowed: Boolean(caps?.projects) },
      { key: 'ethicsDocs', label: 'เอกสารจริยธรรม', allowed: Boolean(caps?.ethicsDocs) },
      { key: 'responses', label: 'คำตอบและอุทธรณ์', allowed: Boolean(caps?.responses) },
      { key: 'withdrawals', label: 'คิวถอนเงิน', allowed: Boolean(caps?.withdrawals) },
      { key: 'refunds', label: 'คืนงบโครงการ', allowed: Boolean(caps?.refunds) },
      { key: 'erasureRequests', label: 'คำขอลบข้อมูล PDPA', allowed: Boolean(caps?.erasureRequests) },
    ];
    return all.filter((t) => t.allowed);
  }, [data]);

  const totalPendingWithdrawalsSatang = useMemo(
    () => (data?.withdrawals ?? []).reduce((sum, w) => sum + w.amountSatang, 0),
    [data],
  );

  const totalPendingRefundsSatang = useMemo(
    () => (data?.refundRequests ?? []).reduce((sum, rf) => sum + rf.amountSatang, 0),
    [data],
  );

  function getTabCount(tabKey: QueueTab): number | string {
    if (!data) return '–';
    if (tabKey === 'refunds') {
      return data.counts.refundRequests ?? data.refundRequests?.length ?? 0;
    }
    return data.counts[tabKey];
  }

  async function runLifecycleJobs() {
    setLifecycleBusy(true);
    setBanner(null);
    const res = await apiRequest<LifecycleRunSummary>('/api/v1/cron/lifecycle', {
      method: 'POST',
      body: JSON.stringify({}),
    });
    setLifecycleBusy(false);
    if (!res.ok) {
      setBanner({
        tone: 'error',
        text: 'ไม่สามารถรันรอบตรวจสอบอัตโนมัติได้ กรุณาลองใหม่อีกครั้ง',
      });
      return;
    }
    const r = res.data;
    setBanner({
      tone: 'success',
      text: `รันรอบตรวจสอบอัตโนมัติสำเร็จ: คืนโควตาหมดเวลา ${r.expiredReservationsReleased} รายการ · อนุมัติคำตอบอัตโนมัติ ${r.autoApprovedCount} รายการ · ปิดคำตอบหมดเขตอุทธรณ์ ${r.autoFinalizedCount} รายการ`,
    });
    await loadQueues();
  }

  async function openEthicsDocument(docId: string) {
    setBanner(null);
    const res = await apiRequest<{ url: string }>(`/api/v1/admin/ethics-docs/${docId}/view-url`);
    if (!res.ok || !res.data.url) {
      setBanner({
        tone: 'error',
        text: 'ไม่สามารถสร้างลิงก์เปิดดูเอกสารได้ กรุณาตรวจสอบสิทธิ์หรือลองใหม่อีกครั้ง',
      });
      return;
    }
    window.open(res.data.url, '_blank', 'noopener,noreferrer');
  }

  async function submitProjectDecision(e: React.FormEvent) {
    e.preventDefault();
    if (!projectTarget || !projectTarget.latestVersionId) return;
    if (projectReason.trim().length < 3) {
      setModalError('กรุณาระบุเหตุผลการพิจารณาอย่างน้อย 3 ตัวอักษร');
      return;
    }
    setActionBusy(true);
    setModalError(null);
    const res = await apiRequest(`/api/v1/admin/projects/${projectTarget.id}/decision`, {
      method: 'POST',
      body: JSON.stringify({
        survey_version_id: projectTarget.latestVersionId,
        decision: projectDecision,
        reason: projectReason.trim(),
      }),
    });
    setActionBusy(false);
    if (!res.ok) {
      setModalError('ไม่สามารถบันทึกผลการพิจารณาโครงการได้ กรุณาตรวจสอบสถานะล่าสุด');
      return;
    }
    closeDialogs();
    setBanner({ tone: 'success', text: `บันทึกผลการพิจารณาโครงการ "${projectTarget.title}" เรียบร้อยแล้ว` });
    await loadQueues();
  }

  async function submitEthicsDecision(e: React.FormEvent) {
    e.preventDefault();
    if (!ethicsTarget) return;
    if (ethicsReason.trim().length < 3) {
      setModalError('กรุณาระบุเหตุผลการตรวจเอกสารอย่างน้อย 3 ตัวอักษร');
      return;
    }
    setActionBusy(true);
    setModalError(null);
    const res = await apiRequest(`/api/v1/admin/ethics-docs/${ethicsTarget.id}/decision`, {
      method: 'POST',
      body: JSON.stringify({
        decision: ethicsDecision,
        reason: ethicsReason.trim(),
        expiry_date: ethicsExpiry.trim() || null,
      }),
    });
    setActionBusy(false);
    if (!res.ok) {
      setModalError('ไม่สามารถบันทึกผลการตรวจเอกสารจริยธรรมได้ กรุณาลองใหม่อีกครั้ง');
      return;
    }
    closeDialogs();
    setBanner({
      tone: 'success',
      text: `บันทึกผลการตรวจเอกสารของโครงการ "${ethicsTarget.projectTitle}" เรียบร้อยแล้ว`,
    });
    await loadQueues();
  }

  async function submitResponseDecision(e: React.FormEvent) {
    e.preventDefault();
    if (!responseTarget) return;
    if (responseNote.trim().length < 3) {
      setModalError('กรุณาระบุเหตุผลการตัดสินอย่างน้อย 3 ตัวอักษร');
      return;
    }
    setActionBusy(true);
    setModalError(null);
    const payload: Record<string, unknown> = {
      decision: responseDecision,
      reason_note: responseNote.trim(),
    };
    if (responseDecision === 'REJECT_APPEALABLE') {
      payload.reason_code = responseReasonCode;
    }
    const res = await apiRequest(`/api/v1/admin/responses/${responseTarget.id}/decision`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setActionBusy(false);
    if (!res.ok) {
      setModalError('ไม่สามารถบันทึกผลการพิจารณาคำตอบได้ กรุณาตรวจสอบสถานะล่าสุด');
      return;
    }
    closeDialogs();
    setBanner({ tone: 'success', text: 'บันทึกผลการพิจารณาคำตอบเรียบร้อยแล้ว' });
    await loadQueues();
  }

  async function markWithdrawalProcessing(wd: AdminWithdrawalItem) {
    setActionBusy(true);
    setBanner(null);
    const res = await apiRequest(`/api/v1/admin/withdrawals/${wd.id}/decision`, {
      method: 'POST',
      body: JSON.stringify({ decision: 'START_PROCESSING' }),
    });
    setActionBusy(false);
    if (!res.ok) {
      setBanner({ tone: 'error', text: 'ไม่สามารถอัปเดตสถานะคำขอถอนเงินได้' });
      return;
    }
    setBanner({ tone: 'success', text: `รับเรื่องคำขอถอนเงินของ ${wd.displayName} เป็นกำลังดำเนินการโอนแล้ว` });
    await loadQueues();
  }

  async function submitWithdrawalDecision(e: React.FormEvent) {
    e.preventDefault();
    if (!withdrawalTarget) return;
    if (withdrawalDecision === 'COMPLETE' && transferRef.trim().length < 3) {
      setModalError('กรุณาระบุหมายเลขอ้างอิงการโอนอย่างน้อย 3 ตัวอักษร');
      return;
    }
    if (withdrawalDecision === 'FAIL' && failureReason.trim().length < 3) {
      setModalError('กรุณาระบุสาเหตุที่โอนไม่สำเร็จอย่างน้อย 3 ตัวอักษร');
      return;
    }
    setActionBusy(true);
    setModalError(null);
    const res = await apiRequest(`/api/v1/admin/withdrawals/${withdrawalTarget.id}/decision`, {
      method: 'POST',
      body: JSON.stringify(
        withdrawalDecision === 'COMPLETE'
          ? { decision: 'COMPLETE', transfer_ref: transferRef.trim() }
          : { decision: 'FAIL', failure_reason: failureReason.trim() },
      ),
    });
    setActionBusy(false);
    if (!res.ok) {
      setModalError('ไม่สามารถบันทึกผลการโอนเงินได้ กรุณาตรวจสอบสถานะและลองใหม่');
      return;
    }
    closeDialogs();
    setBanner({
      tone: 'success',
      text:
        withdrawalDecision === 'COMPLETE'
          ? `ยืนยันการโอนเงิน ${formatBaht(withdrawalTarget.amountSatang)} ให้ ${withdrawalTarget.displayName} เรียบร้อยแล้ว`
          : `บันทึกการโอนไม่สำเร็จและคืนยอดให้ ${withdrawalTarget.displayName} เรียบร้อยแล้ว`,
    });
    await loadQueues();
  }

  async function approveRefundQuick(rf: AdminRefundItem) {
    setActionBusy(true);
    setBanner(null);
    const res = await apiRequest(`/api/v1/admin/refunds/${rf.id}/decision`, {
      method: 'POST',
      body: JSON.stringify({ action: 'approve' }),
    });
    setActionBusy(false);
    if (!res.ok) {
      const reason =
        typeof (res.error.details as { reason?: string } | undefined)?.reason === 'string'
          ? (res.error.details as { reason: string }).reason
          : '';
      if (reason === 'cannot_decide_own_refund') {
        setBanner({
          tone: 'error',
          text: 'ไม่สามารถอนุมัติคำขอคืนงบประมาณของบัญชีตนเองได้ ตามมาตรการป้องกันผลประโยชน์ทับซ้อน',
        });
      } else {
        setBanner({
          tone: 'error',
          text: 'ไม่สามารถอนุมัติคำขอคืนงบประมาณได้ กรุณาตรวจสอบสถานะล่าสุด',
        });
      }
      return;
    }
    setBanner({
      tone: 'success',
      text: `อนุมัติคำขอคืนงบประมาณโครงการ "${rf.projectTitle}" (${formatBaht(rf.amountSatang)}) เรียบร้อยแล้ว`,
    });
    await loadQueues();
  }

  async function submitRefundDecision(e: React.FormEvent) {
    e.preventDefault();
    if (!refundTarget) return;
    if (refundAction === 'complete' && refundTransferRef.trim().length < 3) {
      setModalError('กรุณาระบุหมายเลขอ้างอิงการโอนคืนอย่างน้อย 3 ตัวอักษร');
      return;
    }
    if (refundAction === 'reject' && refundRejectionReason.trim().length < 3) {
      setModalError('กรุณาระบุเหตุผลการปฏิเสธคำขอคืนเงินอย่างน้อย 3 ตัวอักษร');
      return;
    }
    setActionBusy(true);
    setModalError(null);
    const payload: Record<string, string> = { action: refundAction };
    if (refundAction === 'complete') {
      payload.transfer_ref = refundTransferRef.trim();
    } else if (refundAction === 'reject') {
      payload.rejection_reason = refundRejectionReason.trim();
    }
    const res = await apiRequest(`/api/v1/admin/refunds/${refundTarget.id}/decision`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
    setActionBusy(false);
    if (!res.ok) {
      const reason =
        typeof (res.error.details as { reason?: string } | undefined)?.reason === 'string'
          ? (res.error.details as { reason: string }).reason
          : '';
      if (reason === 'cannot_decide_own_refund') {
        setModalError(
          'ไม่สามารถพิจารณาคำขอคืนงบประมาณของบัญชีตนเองได้ ตามมาตรการป้องกันผลประโยชน์ทับซ้อน',
        );
      } else if (reason === 'invalid_refund_status_transition') {
        setModalError('สถานะของคำขอคืนเงินมีการเปลี่ยนแปลงแล้ว กรุณารีเฟรชคิวงาน');
      } else if (reason === 'insufficient_project_available_balance') {
        setModalError('ยอดงบประมาณพร้อมใช้ของโครงการไม่เพียงพอสำหรับการโอนคืนรายการนี้');
      } else {
        setModalError('ไม่สามารถบันทึกผลการพิจารณาคำขอคืนงบประมาณได้ กรุณาลองใหม่อีกครั้ง');
      }
      return;
    }
    const actionSummary =
      refundAction === 'approve'
        ? `อนุมัติคำขอคืนงบประมาณโครงการ "${refundTarget.projectTitle}" เรียบร้อยแล้ว`
        : refundAction === 'complete'
          ? `ยืนยันโอนคืนงบประมาณ ${formatBaht(refundTarget.amountSatang)} สำหรับโครงการ "${refundTarget.projectTitle}" เสร็จสิ้นแล้ว`
          : `บันทึกการปฏิเสธคำขอคืนงบประมาณโครงการ "${refundTarget.projectTitle}" เรียบร้อยแล้ว`;
    closeDialogs();
    setBanner({ tone: 'success', text: actionSummary });
    await loadQueues();
  }

  async function submitErasureExecution(e: React.FormEvent) {
    e.preventDefault();
    if (!erasureTarget || !erasureConfirmed) return;
    setActionBusy(true);
    setModalError(null);
    const res = await apiRequest(`/api/v1/admin/erasure-requests/${erasureTarget.id}/execute`, {
      method: 'POST',
      body: JSON.stringify({
        confirm_note: erasureNote.trim() || undefined,
      }),
    });
    setActionBusy(false);
    if (!res.ok) {
      const reason =
        typeof (res.error.details as { reason?: string } | undefined)?.reason === 'string'
          ? (res.error.details as { reason: string }).reason
          : '';
      if (reason === 'erasure_blocked_by_obligations') {
        setModalError('ผู้ใช้งานยังมีภาระค้างอยู่ (เช่น คำตอบรอตรวจ อุทธรณ์ หรือคำขอถอนเงิน) จึงยังไม่สามารถดำเนินการลบข้อมูลได้');
        await loadQueues();
      } else {
        setModalError('ไม่สามารถดำเนินการลบข้อมูลตามคำขอ PDPA ได้ กรุณาลองใหม่อีกครั้ง');
      }
      return;
    }
    closeDialogs();
    setBanner({
      tone: 'success',
      text: `ดำเนินการลบข้อมูลตัวตนและตัดความเชื่อมโยงคำตอบของ ${erasureTarget.displayName} เรียบร้อยแล้ว`,
    });
    await loadQueues();
  }

  const displayRoles = data?.viewerRoles ?? initialRoles;

  return (
    <div className="adm-console">
      <header className="adm-header">
        <div>
          <h1>ศูนย์ปฏิบัติการและตรวจสอบ</h1>
          <div className="adm-header-sub">
            <span>สิทธิ์ปฏิบัติการของคุณ:</span>
            {displayRoles
              .filter((r) => ROLE_LABELS[r])
              .map((role) => (
                <span key={role} className="adm-role-chip">
                  {ROLE_LABELS[role] ?? role}
                </span>
              ))}
          </div>
        </div>

        <div className="adm-header-actions">
          <button
            type="button"
            className="cp-btn-secondary"
            disabled={loading}
            onClick={() => void loadQueues()}
          >
            {loading ? 'กำลังโหลด…' : 'รีเฟรชคิวงาน'}
          </button>
          {data?.capabilities.lifecycleTrigger && (
            <button
              type="button"
              className="cp-btn-primary"
              disabled={lifecycleBusy}
              onClick={() => void runLifecycleJobs()}
            >
              {lifecycleBusy ? 'กำลังประมวลผล…' : 'รันรอบตรวจสอบอัตโนมัติ'}
            </button>
          )}
        </div>
      </header>

      {banner && (
        <div
          className={`cp-notice ${
            banner.tone === 'success' ? 'cp-notice-success' : 'cp-notice-error'
          }`}
          role={banner.tone === 'error' ? 'alert' : 'status'}
        >
          {banner.text}
        </div>
      )}

      {loadError && (
        <div className="cp-notice cp-notice-error" role="alert">
          {loadError}
        </div>
      )}

      {visibleTabs.length > 0 && (
        <div className="adm-queue-strip" role="tablist" aria-label="คิวงานที่ต้องตรวจสอบ">
          {visibleTabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.key}
              className="adm-queue-tab"
              onClick={() => setActiveTab(tab.key)}
            >
              <span className="adm-queue-tab-label">{tab.label}</span>
              <span className="adm-queue-tab-count">
                {getTabCount(tab.key)}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Active Queue Panel */}
      <section className="adm-panel" role="tabpanel">
        {loading && !data ? (
          <div className="cp-empty">
            <p>กำลังโหลดรายการคิวงาน…</p>
          </div>
        ) : activeTab === 'projects' && data?.capabilities.projects ? (
          <>
            <div className="adm-panel-head">
              <div>
                <h2>คิวอนุมัติโครงการวิจัย</h2>
                <p>
                  ตรวจสอบความเหมาะสมของแบบสอบถามก่อนปลดล็อกให้ผู้เก็บข้อมูลเติมงบประมาณและเผยแพร่
                </p>
              </div>
            </div>
            {data.projects.length === 0 ? (
              <div className="cp-empty">
                <h3>ไม่มีโครงการค้างรอตรวจสอบ</h3>
                <p>โครงการทั้งหมดได้รับการพิจารณาเรียบร้อยแล้ว</p>
              </div>
            ) : (
              <div className="cp-table-wrap">
                <table className="cp-table">
                  <thead>
                    <tr>
                      <th>โครงการ / ผู้สร้าง</th>
                      <th>หมวดหมู่</th>
                      <th>สถานะ</th>
                      <th>จำนวนข้อ / เป้าหมาย</th>
                      <th>รางวัลต่อชุด</th>
                      <th>อัปเดตล่าสุด</th>
                      <th style={{ textAlign: 'right' }}>ดำเนินการ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.projects.map((p) => {
                      const st = projectStatusMeta(p.status);
                      const canDecide =
                        p.status === 'ADMIN_REVIEW' &&
                        !p.isOwnProject &&
                        Boolean(p.latestVersionId) &&
                        p.latestVersionStatus === 'DRAFT' &&
                        !p.latestVersionLocked;
                      return (
                        <tr key={p.id}>
                          <td>
                            <div className="adm-meta-stack">
                              <span className="adm-meta-title">{p.title}</span>
                              <span className="adm-meta-sub">
                                โดย {p.ownerName}
                                {p.requiresEthicsApproval ? ' · ต้องมีเอกสารจริยธรรม' : ''}
                              </span>
                            </div>
                          </td>
                          <td>{categoryLabel(p.category)}</td>
                          <td>
                            <span className={`cp-pill cp-pill-${st.tone}`}>{st.label}</span>
                          </td>
                          <td className="adm-num">
                            {p.questionCount} ข้อ / {p.totalTarget.toLocaleString('th-TH')} ชุด
                          </td>
                          <td className="adm-num">{formatBaht(p.rewardSatang)}</td>
                          <td className="adm-num">{formatDateTimeThai(p.updatedAt)}</td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className="cp-btn-ghost"
                              disabled={!canDecide}
                              title={
                                p.isOwnProject
                                  ? 'ไม่สามารถพิจารณาโครงการของบัญชีตนเองได้'
                                  : p.status !== 'ADMIN_REVIEW'
                                    ? 'รอตรวจเอกสารจริยธรรมก่อน'
                                    : undefined
                              }
                              onClick={() => {
                                setProjectTarget(p);
                                setProjectDecision('APPROVED_FOR_PLATFORM');
                                setProjectReason('');
                                setModalError(null);
                              }}
                            >
                              {p.status === 'ADMIN_REVIEW' ? 'พิจารณา' : 'รอเอกสาร'}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : activeTab === 'ethicsDocs' && data?.capabilities.ethicsDocs ? (
          <>
            <div className="adm-panel-head">
              <div>
                <h2>คิวตรวจเอกสารจริยธรรมการวิจัย (EC/IRB)</h2>
                <p>
                  เปิดดูเอกสารต้นฉบับผ่านลิงก์ชั่วคราวที่ปลอดภัยและบันทึกผลการตรวจสอบก่อนส่งต่อเข้าสู่คิวอนุมัติโครงการ
                </p>
              </div>
            </div>
            {data.ethicsDocs.length === 0 ? (
              <div className="cp-empty">
                <h3>ไม่มีเอกสารจริยธรรมรอตรวจ</h3>
                <p>เอกสารที่ผู้วิจัยอัปโหลดเข้ามาทั้งหมดได้รับการตรวจสอบครบแล้ว</p>
              </div>
            ) : (
              <div className="cp-table-wrap">
                <table className="cp-table">
                  <thead>
                    <tr>
                      <th>โครงการ / ผู้อัปโหลด</th>
                      <th>ประเภทเอกสาร / สถาบัน</th>
                      <th>เลขที่อ้างอิง</th>
                      <th>วันหมดอายุ</th>
                      <th>ขนาดไฟล์</th>
                      <th style={{ textAlign: 'right' }}>ดำเนินการ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.ethicsDocs.map((doc) => (
                      <tr key={doc.id}>
                        <td>
                          <div className="adm-meta-stack">
                            <span className="adm-meta-title">{doc.projectTitle}</span>
                            <span className="adm-meta-sub">
                              โดย {doc.uploadedByName} · {categoryLabel(doc.projectCategory)}
                            </span>
                          </div>
                        </td>
                        <td>
                          <div className="adm-meta-stack">
                            <span className="adm-meta-title">
                              {DOC_TYPE_LABELS[doc.docType] ?? doc.docType}
                            </span>
                            <span className="adm-meta-sub">
                              {doc.institution ?? 'ไม่ระบุสถาบัน'}
                            </span>
                          </div>
                        </td>
                        <td className="adm-num">{doc.referenceNumber ?? '–'}</td>
                        <td className="adm-num">{doc.expiryDate ?? 'ไม่ระบุ'}</td>
                        <td className="adm-num">{formatFileSize(doc.sizeBytes)}</td>
                        <td style={{ textAlign: 'right' }}>
                          <div className="cp-table-actions">
                            <button
                              type="button"
                              className="cp-btn-secondary"
                              onClick={() => void openEthicsDocument(doc.id)}
                            >
                              ดูไฟล์
                            </button>
                            <button
                              type="button"
                              className="cp-btn-ghost"
                              disabled={doc.isOwnUpload}
                              title={
                                doc.isOwnUpload
                                  ? 'ไม่สามารถตรวจสอบเอกสารของบัญชีตนเองได้'
                                  : undefined
                              }
                              onClick={() => {
                                setEthicsTarget(doc);
                                setEthicsDecision('VERIFIED');
                                setEthicsReason('');
                                setEthicsExpiry(doc.expiryDate ?? '');
                                setModalError(null);
                              }}
                            >
                              พิจารณา
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : activeTab === 'responses' && data?.capabilities.responses ? (
          <>
            <div className="adm-panel-head">
              <div>
                <h2>คิวพิจารณาคุณภาพคำตอบและคำร้องอุทธรณ์</h2>
                <p>
                  พิจารณาคำตอบที่ถูกแจ้งตรวจสอบหรือยื่นอุทธรณ์อย่างเป็นกลาง ระบบจะโอนรางวัลหรือคืนงบสำรองเฉพาะเมื่อคำตัดสินสิ้นสุด
                </p>
              </div>
            </div>
            {data.responses.length === 0 ? (
              <div className="cp-empty">
                <h3>ไม่มีคำตอบหรือคำร้องอุทธรณ์ค้างพิจารณา</h3>
                <p>รายการตรวจสอบคุณภาพทั้งหมดได้รับการตัดสินแล้ว</p>
              </div>
            ) : (
              <div className="cp-table-wrap">
                <table className="cp-table">
                  <thead>
                    <tr>
                      <th>โครงการ</th>
                      <th>สถานะ</th>
                      <th>สาเหตุที่แจ้งตรวจ</th>
                      <th>เวลาที่ใช้</th>
                      <th>รางวัล</th>
                      <th style={{ textAlign: 'right' }}>ดำเนินการ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.responses.map((r) => {
                      const st = responseStatusMeta(r.status);
                      return (
                        <tr key={r.id}>
                          <td>
                            <div className="adm-meta-stack">
                              <span className="adm-meta-title">{r.projectTitle}</span>
                              <span className="adm-meta-sub">
                                ส่งเมื่อ {formatDateTimeThai(r.submittedAt)}
                              </span>
                            </div>
                          </td>
                          <td>
                            <span className={`cp-pill cp-pill-${st.tone}`}>{st.label}</span>
                          </td>
                          <td>
                            {r.flags.length > 0
                              ? r.flags.map((f) => qualityFlagLabel(f.reasonCode)).join(' · ')
                              : r.appeals.length > 0
                                ? 'ผู้ตอบยื่นคำร้องอุทธรณ์'
                                : '–'}
                          </td>
                          <td className="adm-num">{formatDurationThai(r.durationSeconds)}</td>
                          <td className="adm-num">{formatBaht(r.rewardSatang)}</td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className="cp-btn-ghost"
                              disabled={r.isOwnProject}
                              title={
                                r.isOwnProject
                                  ? 'ไม่สามารถตัดสินคำตอบในโครงการของบัญชีตนเองได้'
                                  : undefined
                              }
                              onClick={() => {
                                setResponseTarget(r);
                                setResponseDecision('APPROVE');
                                setResponseReasonCode(
                                  r.flags[0]?.reasonCode ?? QUALITY_FLAG_OPTIONS[0].value,
                                );
                                setResponseNote('');
                                setModalError(null);
                              }}
                            >
                              ตรวจคำตอบ
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : activeTab === 'withdrawals' && data?.capabilities.withdrawals ? (
          <>
            <div className="adm-panel-head">
              <div>
                <h2>คิวโอนเงินรางวัลให้ผู้ตอบแบบสอบถาม</h2>
                <div className="adm-summary-inline">
                  <span>
                    รายการรอโอน: <strong>{data.withdrawals.length}</strong> รายการ
                  </span>
                  <span>
                    ยอดโอนสุทธิรวม: <strong>{formatBaht(totalPendingWithdrawalsSatang)}</strong>
                  </span>
                </div>
              </div>
              {data.withdrawals.length > 0 && (
                <a
                  href="/api/v1/admin/withdrawals/export"
                  className="cp-btn-secondary"
                >
                  ดาวน์โหลด CSV สำหรับโอนแบบกลุ่ม
                </a>
              )}
            </div>
            {data.withdrawals.length === 0 ? (
              <div className="cp-empty">
                <h3>ไม่มีคำขอถอนเงินค้างดำเนินการ</h3>
                <p>คำขอถอนเงินทั้งหมดได้รับการโอนและปิดรายการเรียบร้อยแล้ว</p>
              </div>
            ) : (
              <div className="cp-table-wrap">
                <table className="cp-table">
                  <thead>
                    <tr>
                      <th>ผู้ขอถอนเงิน</th>
                      <th>ยอดโอนสุทธิ</th>
                      <th>ค่าธรรมเนียม</th>
                      <th>สถานะ</th>
                      <th>วันที่ขอถอน</th>
                      <th style={{ textAlign: 'right' }}>ดำเนินการ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.withdrawals.map((w) => {
                      const st = WITHDRAWAL_STATUS_META[w.status] ?? {
                        label: w.status,
                        tone: 'neutral',
                      };
                      return (
                        <tr key={w.id}>
                          <td>
                            <div className="adm-meta-stack">
                              <span className="adm-meta-title">{w.displayName}</span>
                              <span className="adm-meta-sub">{w.id.slice(0, 8)}</span>
                            </div>
                          </td>
                          <td className="adm-num">
                            <strong>{formatBaht(w.amountSatang)}</strong>
                          </td>
                          <td className="adm-num">{formatBaht(w.feeSatang)}</td>
                          <td>
                            <span className={`cp-pill cp-pill-${st.tone}`}>{st.label}</span>
                          </td>
                          <td className="adm-num">{formatDateTimeThai(w.createdAt)}</td>
                          <td style={{ textAlign: 'right' }}>
                            <div className="cp-table-actions">
                              {(w.status === 'REQUESTED' || w.status === 'RISK_CHECK') && (
                                <button
                                  type="button"
                                  className="cp-btn-secondary"
                                  disabled={actionBusy || w.isOwnRequest}
                                  onClick={() => void markWithdrawalProcessing(w)}
                                >
                                  รับเรื่องโอน
                                </button>
                              )}
                              <button
                                type="button"
                                className="cp-btn-ghost"
                                disabled={w.isOwnRequest}
                                title={
                                  w.isOwnRequest
                                    ? 'ไม่สามารถอนุมัติคำขอถอนเงินของบัญชีตนเองได้'
                                    : undefined
                                }
                                onClick={() => {
                                  setWithdrawalTarget(w);
                                  setWithdrawalDecision('COMPLETE');
                                  setTransferRef('');
                                  setFailureReason('');
                                  setModalError(null);
                                }}
                              >
                                บันทึกผลโอน
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : activeTab === 'refunds' && data?.capabilities.refunds ? (
          <>
            <div className="adm-panel-head">
              <div>
                <h2>คิวคืนงบประมาณโครงการ</h2>
                <div className="adm-summary-inline">
                  <span>
                    รายการรอดำเนินการ: <strong>{(data.refundRequests ?? []).length}</strong> รายการ
                  </span>
                  <span>
                    ยอดขอคืนรวม: <strong>{formatBaht(totalPendingRefundsSatang)}</strong>
                  </span>
                </div>
              </div>
            </div>
            {(data.refundRequests ?? []).length === 0 ? (
              <div className="cp-empty">
                <h3>ไม่มีคำขอคืนงบประมาณโครงการค้างดำเนินการ</h3>
                <p>คำขอคืนงบประมาณทั้งหมดได้รับการตรวจสอบและดำเนินการเรียบร้อยแล้ว</p>
              </div>
            ) : (
              <div className="cp-table-wrap">
                <table className="cp-table">
                  <thead>
                    <tr>
                      <th>โครงการ / ผู้ขอคืน</th>
                      <th>ยอดขอคืน</th>
                      <th>เหตุผล / ช่องทางรับเงิน</th>
                      <th>สถานะ</th>
                      <th>วันที่ยื่นคำขอ</th>
                      <th style={{ textAlign: 'right' }}>ดำเนินการ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data.refundRequests ?? []).map((rf) => {
                      const st = REFUND_STATUS_META[rf.status] ?? {
                        label: rf.status,
                        tone: 'neutral',
                      };
                      return (
                        <tr key={rf.id}>
                          <td>
                            <div className="adm-meta-stack">
                              <span className="adm-meta-title">{rf.projectTitle}</span>
                              <span className="adm-meta-sub">
                                โดย {rf.requesterName} · {rf.id.slice(0, 8)}
                              </span>
                            </div>
                          </td>
                          <td className="adm-num">
                            <strong>{formatBaht(rf.amountSatang)}</strong>
                          </td>
                          <td>
                            <div className="adm-meta-stack">
                              <span>{rf.reason}</span>
                              {rf.destinationNote && (
                                <span className="adm-meta-sub">
                                  ช่องทาง: {rf.destinationNote}
                                </span>
                              )}
                            </div>
                          </td>
                          <td>
                            <span className={`cp-pill cp-pill-${st.tone}`}>{st.label}</span>
                          </td>
                          <td className="adm-num">{formatDateTimeThai(rf.createdAt)}</td>
                          <td style={{ textAlign: 'right' }}>
                            <div className="cp-table-actions">
                              {rf.status === 'REQUESTED' && (
                                <button
                                  type="button"
                                  className="cp-btn-secondary"
                                  disabled={actionBusy || rf.isOwnRequest}
                                  title={
                                    rf.isOwnRequest
                                      ? 'ไม่สามารถอนุมัติคำขอคืนงบประมาณของบัญชีตนเองได้'
                                      : undefined
                                  }
                                  onClick={() => void approveRefundQuick(rf)}
                                >
                                  อนุมัติ
                                </button>
                              )}
                              <button
                                type="button"
                                className="cp-btn-ghost"
                                disabled={rf.isOwnRequest}
                                title={
                                  rf.isOwnRequest
                                    ? 'ไม่สามารถพิจารณาคำขอคืนงบประมาณของบัญชีตนเองได้'
                                    : undefined
                                }
                                onClick={() => {
                                  setRefundTarget(rf);
                                  setRefundAction(
                                    rf.status === 'REQUESTED' ? 'approve' : 'complete',
                                  );
                                  setRefundTransferRef(rf.transferRef ?? '');
                                  setRefundRejectionReason(rf.rejectionReason ?? '');
                                  setModalError(null);
                                }}
                              >
                                พิจารณา / โอนคืน
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : activeTab === 'erasureRequests' && data?.capabilities.erasureRequests ? (
          <>
            <div className="adm-panel-head">
              <div>
                <h2>คิวคำขอลบข้อมูลส่วนบุคคล (PDPA)</h2>
                <p>
                  ลบข้อมูลระบุตัวตน ตัดความเชื่อมโยงคำตอบเป็นข้อมูลนิรนามถาวร และคงบันทึกบัญชีการเงินตามกฎหมาย 7 ปี
                </p>
              </div>
            </div>
            {data.erasureRequests.length === 0 ? (
              <div className="cp-empty">
                <h3>ไม่มีคำขอลบข้อมูล PDPA ค้างดำเนินการ</h3>
                <p>คำขอใช้สิทธิ์ตามกฎหมายทั้งหมดได้รับการจัดการแล้ว</p>
              </div>
            ) : (
              <div className="cp-table-wrap">
                <table className="cp-table">
                  <thead>
                    <tr>
                      <th>ผู้ยื่นคำขอ</th>
                      <th>สถานะ</th>
                      <th>ข้อติดค้าง</th>
                      <th>หมายเหตุ</th>
                      <th>วันที่ยื่นคำขอ</th>
                      <th style={{ textAlign: 'right' }}>ดำเนินการ</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.erasureRequests.map((req) => {
                      const st = ERASURE_STATUS_META[req.status] ?? {
                        label: req.status,
                        tone: 'neutral',
                      };
                      return (
                        <tr key={req.id}>
                          <td>
                            <div className="adm-meta-stack">
                              <span className="adm-meta-title">{req.displayName}</span>
                              <span className="adm-meta-sub">{req.userId.slice(0, 8)}</span>
                            </div>
                          </td>
                          <td>
                            <span className={`cp-pill cp-pill-${st.tone}`}>{st.label}</span>
                          </td>
                          <td>
                            {req.blockingReasons.length > 0
                              ? req.blockingReasons
                                  .map((r) => BLOCKING_REASON_LABELS[r] ?? r)
                                  .join(', ')
                              : 'ไม่มีข้อติดค้าง'}
                          </td>
                          <td>{req.notes ?? '–'}</td>
                          <td className="adm-num">{formatDateTimeThai(req.createdAt)}</td>
                          <td style={{ textAlign: 'right' }}>
                            <button
                              type="button"
                              className="cp-btn-ghost"
                              disabled={req.isOwnRequest}
                              onClick={() => {
                                setErasureTarget(req);
                                setErasureNote('');
                                setErasureConfirmed(false);
                                setModalError(null);
                              }}
                            >
                              ตรวจสอบและดำเนินการ
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : null}
      </section>

      {/* Shared Native Review Dialog */}
      <dialog
        ref={dialogRef}
        className="cp-dialog"
        onCancel={(e) => {
          e.preventDefault();
          closeDialogs();
        }}
        onClick={(e) => {
          if (e.target === dialogRef.current) {
            closeDialogs();
          }
        }}
      >
        {projectTarget && (
          <form onSubmit={submitProjectDecision} className="cp-dialog-inner">
            <div className="cp-dialog-head">
              <div>
                <h2 style={{ margin: 0, fontSize: '1.05rem' }}>พิจารณาโครงการวิจัย</h2>
                <p className="cp-hint" style={{ margin: '3px 0 0' }}>
                  {projectTarget.title} · เวอร์ชัน {projectTarget.latestVersionNumber ?? 1}
                </p>
              </div>
              <button type="button" className="cp-btn-secondary" onClick={closeDialogs}>
                ปิด
              </button>
            </div>
            <div className="cp-dialog-body">
              <dl className="cp-dl">
                <div>
                  <dt>ผู้สร้างโครงการ</dt>
                  <dd>{projectTarget.ownerName}</dd>
                </div>
                <div>
                  <dt>หมวดหมู่</dt>
                  <dd>{categoryLabel(projectTarget.category)}</dd>
                </div>
                <div>
                  <dt>จำนวนคำถาม / เป้าหมาย</dt>
                  <dd>
                    {projectTarget.questionCount} ข้อ · {projectTarget.totalTarget.toLocaleString('th-TH')} ชุด
                  </dd>
                </div>
                <div>
                  <dt>รางวัลต่อคำตอบ</dt>
                  <dd>{formatBaht(projectTarget.rewardSatang)}</dd>
                </div>
              </dl>

              <div className="adm-review-section">
                <h3>ผลการพิจารณา</h3>
                <div className="adm-decision-row">
                  <button
                    type="button"
                    className="adm-decision-choice"
                    aria-pressed={projectDecision === 'APPROVED_FOR_PLATFORM'}
                    onClick={() => setProjectDecision('APPROVED_FOR_PLATFORM')}
                  >
                    อนุมัติโครงการ
                  </button>
                  <button
                    type="button"
                    className="adm-decision-choice"
                    data-tone="warning"
                    aria-pressed={projectDecision === 'NEEDS_REVISION'}
                    onClick={() => setProjectDecision('NEEDS_REVISION')}
                  >
                    ส่งกลับให้แก้ไข
                  </button>
                  <button
                    type="button"
                    className="adm-decision-choice"
                    data-tone="danger"
                    aria-pressed={projectDecision === 'REJECTED'}
                    onClick={() => setProjectDecision('REJECTED')}
                  >
                    ไม่อนุมัติ
                  </button>
                </div>

                <div className="cp-field">
                  <label htmlFor="adm-proj-reason">เหตุผลและข้อเสนอแนะถึงผู้สร้างโครงการ</label>
                  <textarea
                    id="adm-proj-reason"
                    rows={3}
                    value={projectReason}
                    disabled={actionBusy}
                    placeholder="ระบุเหตุผลการอนุมัติหรือจุดที่ต้องแก้ไข"
                    onChange={(e) => setProjectReason(e.target.value)}
                  />
                </div>

                {modalError && (
                  <div className="cp-notice cp-notice-error" role="alert">
                    {modalError}
                  </div>
                )}

                <div className="cp-flag-actions">
                  <button
                    type="submit"
                    className="cp-btn-primary"
                    disabled={actionBusy || projectReason.trim().length < 3}
                  >
                    {actionBusy ? 'กำลังบันทึก…' : 'ยืนยันผลการพิจารณา'}
                  </button>
                  <button type="button" className="cp-btn-secondary" onClick={closeDialogs}>
                    ยกเลิก
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}

        {ethicsTarget && (
          <form onSubmit={submitEthicsDecision} className="cp-dialog-inner">
            <div className="cp-dialog-head">
              <div>
                <h2 style={{ margin: 0, fontSize: '1.05rem' }}>พิจารณาเอกสารจริยธรรม</h2>
                <p className="cp-hint" style={{ margin: '3px 0 0' }}>
                  {ethicsTarget.projectTitle}
                </p>
              </div>
              <button type="button" className="cp-btn-secondary" onClick={closeDialogs}>
                ปิด
              </button>
            </div>
            <div className="cp-dialog-body">
              <dl className="cp-dl">
                <div>
                  <dt>ประเภทเอกสาร</dt>
                  <dd>{DOC_TYPE_LABELS[ethicsTarget.docType] ?? ethicsTarget.docType}</dd>
                </div>
                <div>
                  <dt>สถาบันผู้ออกเอกสาร</dt>
                  <dd>{ethicsTarget.institution ?? 'ไม่ระบุ'}</dd>
                </div>
                <div>
                  <dt>เลขที่อ้างอิง</dt>
                  <dd>{ethicsTarget.referenceNumber ?? 'ไม่ระบุ'}</dd>
                </div>
                <div>
                  <dt>ไฟล์แนบ</dt>
                  <dd>
                    <button
                      type="button"
                      className="cp-btn-ghost"
                      onClick={() => void openEthicsDocument(ethicsTarget.id)}
                    >
                      เปิดดูเอกสารต้นฉบับ ({formatFileSize(ethicsTarget.sizeBytes)})
                    </button>
                  </dd>
                </div>
              </dl>

              <div className="adm-review-section">
                <h3>ผลการตรวจสอบเอกสาร</h3>
                <div className="adm-decision-row">
                  <button
                    type="button"
                    className="adm-decision-choice"
                    aria-pressed={ethicsDecision === 'VERIFIED'}
                    onClick={() => setEthicsDecision('VERIFIED')}
                  >
                    ผ่านการตรวจสอบ
                  </button>
                  <button
                    type="button"
                    className="adm-decision-choice"
                    data-tone="warning"
                    aria-pressed={ethicsDecision === 'NEEDS_REVISION'}
                    onClick={() => setEthicsDecision('NEEDS_REVISION')}
                  >
                    ขอเอกสารเพิ่มเติม
                  </button>
                  <button
                    type="button"
                    className="adm-decision-choice"
                    data-tone="danger"
                    aria-pressed={ethicsDecision === 'REJECTED'}
                    onClick={() => setEthicsDecision('REJECTED')}
                  >
                    ไม่ผ่านการรับรอง
                  </button>
                </div>

                <div className="cp-field">
                  <label htmlFor="adm-ethics-expiry">วันหมดอายุเอกสาร (ถ้ามี)</label>
                  <input
                    id="adm-ethics-expiry"
                    type="date"
                    value={ethicsExpiry}
                    disabled={actionBusy}
                    onChange={(e) => setEthicsExpiry(e.target.value)}
                  />
                </div>

                <div className="cp-field">
                  <label htmlFor="adm-ethics-reason">บันทึกผลการตรวจสอบ</label>
                  <textarea
                    id="adm-ethics-reason"
                    rows={3}
                    value={ethicsReason}
                    disabled={actionBusy}
                    placeholder="ระบุผลการตรวจสอบความถูกต้องของเอกสารรับรองจริยธรรม"
                    onChange={(e) => setEthicsReason(e.target.value)}
                  />
                </div>

                {modalError && (
                  <div className="cp-notice cp-notice-error" role="alert">
                    {modalError}
                  </div>
                )}

                <div className="cp-flag-actions">
                  <button
                    type="submit"
                    className="cp-btn-primary"
                    disabled={actionBusy || ethicsReason.trim().length < 3}
                  >
                    {actionBusy ? 'กำลังบันทึก…' : 'ยืนยันผลการตรวจเอกสาร'}
                  </button>
                  <button type="button" className="cp-btn-secondary" onClick={closeDialogs}>
                    ยกเลิก
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}

        {responseTarget && (
          <form onSubmit={submitResponseDecision} className="cp-dialog-inner">
            <div className="cp-dialog-head">
              <div>
                <h2 style={{ margin: 0, fontSize: '1.05rem' }}>
                  พิจารณาคำตอบ · {responseTarget.projectTitle}
                </h2>
                <p className="cp-hint" style={{ margin: '3px 0 0' }}>
                  ใช้เวลา {formatDurationThai(responseTarget.durationSeconds)} · รางวัล{' '}
                  {formatBaht(responseTarget.rewardSatang)}
                </p>
              </div>
              <button type="button" className="cp-btn-secondary" onClick={closeDialogs}>
                ปิด
              </button>
            </div>
            <div className="cp-dialog-body">
              {responseTarget.flags.length > 0 && (
                <div className="adm-review-section" style={{ borderTop: 0, paddingTop: 0 }}>
                  <h3>เหตุผลที่ถูกแจ้งตรวจสอบ</h3>
                  {responseTarget.flags.map((f) => (
                    <div key={f.id} className="adm-quote-block">
                      <strong>{qualityFlagLabel(f.reasonCode)}</strong>
                      {f.note ? `\n${f.note}` : ''}
                    </div>
                  ))}
                </div>
              )}

              {responseTarget.appeals.length > 0 && (
                <div className="adm-review-section">
                  <h3>คำร้องอุทธรณ์จากผู้ตอบ</h3>
                  {responseTarget.appeals.map((a) => (
                    <div key={a.id} className="adm-quote-block">
                      {a.statement}
                    </div>
                  ))}
                </div>
              )}

              <div className="adm-review-section">
                <h3>คำตอบที่ส่งเข้ามา ({responseTarget.answers.length} ข้อ)</h3>
                {responseTarget.answers.length === 0 ? (
                  <p className="cp-hint">ไม่มีรายละเอียดคำตอบ</p>
                ) : (
                  responseTarget.answers.map((ans, idx) => (
                    <div key={ans.questionId + '-' + idx} className="cp-answer-item">
                      <div className="cp-answer-q">
                        {idx + 1}. {ans.questionText}
                      </div>
                      <div className="cp-answer-a">{ans.answerDisplay}</div>
                    </div>
                  ))
                )}
              </div>

              <div className="adm-review-section">
                <h3>คำตัดสินของทีมงานกลาง</h3>
                <div className="adm-decision-row">
                  <button
                    type="button"
                    className="adm-decision-choice"
                    aria-pressed={responseDecision === 'APPROVE'}
                    onClick={() => setResponseDecision('APPROVE')}
                  >
                    {responseTarget.status === 'APPEAL_OPEN'
                      ? 'อุทธรณ์ผ่าน (อนุมัติรางวัล)'
                      : 'อนุมัติคำตอบ (จ่ายรางวัล)'}
                  </button>
                  {responseTarget.status === 'UNDER_REVIEW' ? (
                    <button
                      type="button"
                      className="adm-decision-choice"
                      data-tone="warning"
                      aria-pressed={responseDecision === 'REJECT_APPEALABLE'}
                      onClick={() => setResponseDecision('REJECT_APPEALABLE')}
                    >
                      ปฏิเสธ (เปิดสิทธิ์อุทธรณ์)
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="adm-decision-choice"
                      data-tone="danger"
                      aria-pressed={responseDecision === 'REJECT_FINAL'}
                      onClick={() => setResponseDecision('REJECT_FINAL')}
                    >
                      อุทธรณ์ไม่ผ่าน (คืนงบสำรอง)
                    </button>
                  )}
                </div>

                {responseDecision === 'REJECT_APPEALABLE' && (
                  <div className="cp-field">
                    <label htmlFor="adm-resp-code">หมวดหมู่เหตุผลที่ไม่ผ่านเกณฑ์</label>
                    <select
                      id="adm-resp-code"
                      value={responseReasonCode}
                      disabled={actionBusy}
                      onChange={(e) => setResponseReasonCode(e.target.value)}
                    >
                      {QUALITY_FLAG_OPTIONS.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="cp-field">
                  <label htmlFor="adm-resp-note">บันทึกคำตัดสิน</label>
                  <textarea
                    id="adm-resp-note"
                    rows={3}
                    value={responseNote}
                    disabled={actionBusy}
                    placeholder="ระบุเหตุผลการพิจารณาอย่างชัดเจนเพื่อบันทึกในประวัติการตรวจสอบ"
                    onChange={(e) => setResponseNote(e.target.value)}
                  />
                </div>

                {modalError && (
                  <div className="cp-notice cp-notice-error" role="alert">
                    {modalError}
                  </div>
                )}

                <div className="cp-flag-actions">
                  <button
                    type="submit"
                    className="cp-btn-primary"
                    disabled={actionBusy || responseNote.trim().length < 3}
                  >
                    {actionBusy ? 'กำลังบันทึก…' : 'ยืนยันคำตัดสิน'}
                  </button>
                  <button type="button" className="cp-btn-secondary" onClick={closeDialogs}>
                    ยกเลิก
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}

        {withdrawalTarget && (
          <form onSubmit={submitWithdrawalDecision} className="cp-dialog-inner">
            <div className="cp-dialog-head">
              <div>
                <h2 style={{ margin: 0, fontSize: '1.05rem' }}>บันทึกผลการโอนเงินรางวัล</h2>
                <p className="cp-hint" style={{ margin: '3px 0 0' }}>
                  {withdrawalTarget.displayName} · ยอดโอนสุทธิ{' '}
                  {formatBaht(withdrawalTarget.amountSatang)}
                </p>
              </div>
              <button type="button" className="cp-btn-secondary" onClick={closeDialogs}>
                ปิด
              </button>
            </div>
            <div className="cp-dialog-body">
              <div className="adm-decision-row">
                <button
                  type="button"
                  className="adm-decision-choice"
                  aria-pressed={withdrawalDecision === 'COMPLETE'}
                  onClick={() => setWithdrawalDecision('COMPLETE')}
                >
                  ยืนยันโอนเงินสำเร็จ
                </button>
                <button
                  type="button"
                  className="adm-decision-choice"
                  data-tone="danger"
                  aria-pressed={withdrawalDecision === 'FAIL'}
                  onClick={() => setWithdrawalDecision('FAIL')}
                >
                  โอนไม่สำเร็จ (คืนยอดเข้ากระเป๋า)
                </button>
              </div>

              {withdrawalDecision === 'COMPLETE' ? (
                <div className="cp-field">
                  <label htmlFor="adm-wd-ref">หมายเลขอ้างอิงการโอน / สลิปธนาคาร</label>
                  <input
                    id="adm-wd-ref"
                    type="text"
                    value={transferRef}
                    disabled={actionBusy}
                    placeholder="ระบุเลขอ้างอิงการโอนเงิน"
                    onChange={(e) => setTransferRef(e.target.value)}
                  />
                </div>
              ) : (
                <div className="cp-field">
                  <label htmlFor="adm-wd-fail">สาเหตุที่การโอนไม่สำเร็จ</label>
                  <textarea
                    id="adm-wd-fail"
                    rows={3}
                    value={failureReason}
                    disabled={actionBusy}
                    placeholder="ระบุสาเหตุ เช่น ชื่อบัญชีไม่ตรงกับข้อมูลยืนยันตัวตน"
                    onChange={(e) => setFailureReason(e.target.value)}
                  />
                </div>
              )}

              {modalError && (
                <div className="cp-notice cp-notice-error" role="alert">
                  {modalError}
                </div>
              )}

              <div className="cp-flag-actions">
                <button
                  type="submit"
                  className={withdrawalDecision === 'FAIL' ? 'adm-danger-btn' : 'cp-btn-primary'}
                  disabled={
                    actionBusy ||
                    (withdrawalDecision === 'COMPLETE'
                      ? transferRef.trim().length < 3
                      : failureReason.trim().length < 3)
                  }
                >
                  {actionBusy ? 'กำลังบันทึก…' : 'ยืนยันรายการ'}
                </button>
                <button type="button" className="cp-btn-secondary" onClick={closeDialogs}>
                  ยกเลิก
                </button>
              </div>
            </div>
          </form>
        )}

        {refundTarget && (
          <form onSubmit={submitRefundDecision} className="cp-dialog-inner">
            <div className="cp-dialog-head">
              <div>
                <h2 style={{ margin: 0, fontSize: '1.05rem' }}>
                  พิจารณาคำขอคืนงบประมาณโครงการ
                </h2>
                <p className="cp-hint" style={{ margin: '3px 0 0' }}>
                  {refundTarget.projectTitle} · ยอดขอคืน{' '}
                  {formatBaht(refundTarget.amountSatang)}
                </p>
              </div>
              <button type="button" className="cp-btn-secondary" onClick={closeDialogs}>
                ปิด
              </button>
            </div>
            <div className="cp-dialog-body">
              <dl className="cp-dl">
                <div>
                  <dt>ผู้ยื่นคำขอ</dt>
                  <dd>{refundTarget.requesterName}</dd>
                </div>
                <div>
                  <dt>จำนวนเงินขอคืน</dt>
                  <dd className="adm-num">{formatBaht(refundTarget.amountSatang)}</dd>
                </div>
                <div>
                  <dt>สถานะปัจจุบัน</dt>
                  <dd>
                    <span
                      className={`cp-pill cp-pill-${(REFUND_STATUS_META[refundTarget.status] ?? { tone: 'neutral' }).tone}`}
                    >
                      {(REFUND_STATUS_META[refundTarget.status] ?? { label: refundTarget.status }).label}
                    </span>
                  </dd>
                </div>
                <div>
                  <dt>วันที่ยื่นคำขอ</dt>
                  <dd>{formatDateTimeThai(refundTarget.createdAt)}</dd>
                </div>
              </dl>

              <div className="adm-review-section">
                <h3>เหตุผลและช่องทางรับเงินคืน</h3>
                <div className="adm-quote-block">
                  {refundTarget.reason}
                  {refundTarget.destinationNote
                    ? `\n\nช่องทางรับเงินคืน: ${refundTarget.destinationNote}`
                    : ''}
                </div>
              </div>

              <div className="adm-review-section">
                <h3>การดำเนินการ</h3>
                <div className="adm-decision-row">
                  {refundTarget.status === 'REQUESTED' && (
                    <button
                      type="button"
                      className="adm-decision-choice"
                      aria-pressed={refundAction === 'approve'}
                      onClick={() => setRefundAction('approve')}
                    >
                      อนุมัติ
                    </button>
                  )}
                  <button
                    type="button"
                    className="adm-decision-choice"
                    aria-pressed={refundAction === 'complete'}
                    onClick={() => setRefundAction('complete')}
                  >
                    โอนคืนเสร็จสิ้น
                  </button>
                  <button
                    type="button"
                    className="adm-decision-choice"
                    data-tone="danger"
                    aria-pressed={refundAction === 'reject'}
                    onClick={() => setRefundAction('reject')}
                  >
                    ปฏิเสธ
                  </button>
                </div>

                {refundAction === 'complete' && (
                  <div className="cp-field">
                    <label htmlFor="adm-refund-ref">หมายเลขอ้างอิงการโอนคืน / สลิปธนาคาร</label>
                    <input
                      id="adm-refund-ref"
                      type="text"
                      value={refundTransferRef}
                      disabled={actionBusy}
                      placeholder="ระบุเลขอ้างอิงการโอนคืนงบประมาณ"
                      onChange={(e) => setRefundTransferRef(e.target.value)}
                    />
                  </div>
                )}

                {refundAction === 'reject' && (
                  <div className="cp-field">
                    <label htmlFor="adm-refund-reject">เหตุผลการปฏิเสธคำขอคืนเงิน</label>
                    <textarea
                      id="adm-refund-reject"
                      rows={3}
                      value={refundRejectionReason}
                      disabled={actionBusy}
                      placeholder="ระบุเหตุผลที่ไม่อนุมัติคำขอคืนงบประมาณให้ผู้วิจัยทราบ"
                      onChange={(e) => setRefundRejectionReason(e.target.value)}
                    />
                  </div>
                )}

                {modalError && (
                  <div className="cp-notice cp-notice-error" role="alert">
                    {modalError}
                  </div>
                )}

                <div className="cp-flag-actions">
                  <button
                    type="submit"
                    className={refundAction === 'reject' ? 'adm-danger-btn' : 'cp-btn-primary'}
                    disabled={
                      actionBusy ||
                      (refundAction === 'complete' && refundTransferRef.trim().length < 3) ||
                      (refundAction === 'reject' && refundRejectionReason.trim().length < 3)
                    }
                  >
                    {actionBusy
                      ? 'กำลังบันทึก…'
                      : refundAction === 'approve'
                        ? 'ยืนยันอนุมัติคำขอ'
                        : refundAction === 'complete'
                          ? 'ยืนยันโอนคืนเสร็จสิ้น'
                          : 'ยืนยันปฏิเสธคำขอ'}
                  </button>
                  <button type="button" className="cp-btn-secondary" onClick={closeDialogs}>
                    ยกเลิก
                  </button>
                </div>
              </div>
            </div>
          </form>
        )}

        {erasureTarget && (
          <form onSubmit={submitErasureExecution} className="cp-dialog-inner">
            <div className="cp-dialog-head">
              <div>
                <h2 style={{ margin: 0, fontSize: '1.05rem' }}>ดำเนินการคำขอลบข้อมูล PDPA</h2>
                <p className="cp-hint" style={{ margin: '3px 0 0' }}>
                  ผู้ยื่นคำขอ: {erasureTarget.displayName}
                </p>
              </div>
              <button type="button" className="cp-btn-secondary" onClick={closeDialogs}>
                ปิด
              </button>
            </div>
            <div className="cp-dialog-body">
              <div className="cp-notice">
                ระบบจะตรวจสอบภาระค้างล่าสุดก่อนลบข้อมูล หากไม่มีรายการค้างจะดำเนินการลบข้อมูลระบุตัวตนใน Identity Vault ตัดความเชื่อมโยงคำตอบเป็นข้อมูลนิรนามถาวร และเก็บรักษาบันทึกบัญชีการเงินตามกฎหมาย 7 ปี
              </div>

              {erasureTarget.blockingReasons.length > 0 && (
                <div className="cp-notice cp-notice-error">
                  <strong>ข้อติดค้างล่าสุดที่บันทึกไว้:</strong>{' '}
                  {erasureTarget.blockingReasons
                    .map((r) => BLOCKING_REASON_LABELS[r] ?? r)
                    .join(', ')}
                </div>
              )}

              <div className="cp-field">
                <label htmlFor="adm-erasure-note">บันทึกเจ้าหน้าที่ (ไม่บังคับ)</label>
                <textarea
                  id="adm-erasure-note"
                  rows={2}
                  value={erasureNote}
                  disabled={actionBusy}
                  placeholder="ระบุบันทึกเพิ่มเติมสำหรับการตรวจสอบย้อนหลัง"
                  onChange={(e) => setErasureNote(e.target.value)}
                />
              </div>

              <label className="adm-check-row">
                <input
                  type="checkbox"
                  checked={erasureConfirmed}
                  disabled={actionBusy}
                  onChange={(e) => setErasureConfirmed(e.target.checked)}
                />
                <span>
                  ยืนยันการดำเนินการลบข้อมูลส่วนบุคคลและทำให้คำตอบเป็นข้อมูลนิรนามถาวร (ไม่สามารถย้อนกลับได้)
                </span>
              </label>

              {modalError && (
                <div className="cp-notice cp-notice-error" role="alert">
                  {modalError}
                </div>
              )}

              <div className="cp-flag-actions">
                <button
                  type="submit"
                  className="adm-danger-btn"
                  disabled={actionBusy || !erasureConfirmed}
                >
                  {actionBusy ? 'กำลังดำเนินการ…' : 'ยืนยันลบข้อมูลตาม PDPA'}
                </button>
                <button type="button" className="cp-btn-secondary" onClick={closeDialogs}>
                  ยกเลิก
                </button>
              </div>
            </div>
          </form>
        )}
      </dialog>
    </div>
  );
}
