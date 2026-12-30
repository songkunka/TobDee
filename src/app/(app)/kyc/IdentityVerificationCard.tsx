'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import { apiRequest } from '@/lib/api/client';
import type { IdentityVerificationReadiness } from '@/modules/identity/readiness';
import type {
  KycRejectionReason,
  UserIdentitySummary,
} from '@/modules/identity/service';
import { EmbeddedIappKycFlow } from './EmbeddedIappKycFlow';

export interface IdentityVerificationCardProps {
  readiness: IdentityVerificationReadiness;
  initialSummary?: UserIdentitySummary;
  /** Backward-compatible fallback when rendered standalone without initialSummary. */
  currentStatus?: string;
  isReturnFlow?: boolean;
  returnSessionId?: string | null;
  onStatusRefresh?: () => void;
}

interface StatusApiPayload extends UserIdentitySummary {
  readiness: IdentityVerificationReadiness;
}

const POLL_DELAYS_MS = [0, 2500, 3500, 4500, 5500, 6500, 8000, 10000] as const;

const PROVIDER_DISPLAY_NAMES: Record<string, string> = {
  didit: 'Didit eKYC',
  iapp: 'iApp eKYC',
  thaid_rp: 'ThaID (กรมการปกครอง)',
  ekyc_vendor: 'ระบบยืนยันตัวตน eKYC',
};

const REJECTION_COPY: Record<
  KycRejectionReason,
  { title: string; body: string; canRetry: boolean }
> = {
  age_below_minimum: {
    title: 'อายุยังไม่ถึงเกณฑ์ 20 ปีบริบูรณ์ขึ้นไป',
    body: 'แพลตฟอร์มตอบดีเปิดให้บริการเฉพาะผู้ที่มีอายุ 20 ปีบริบูรณ์ขึ้นไป หากระบบอ่านข้อมูลวันเกิดคลาดเคลื่อน สามารถตรวจสอบเอกสารแล้วดำเนินการใหม่ได้',
    canRetry: true,
  },
  duplicate_identity_detected: {
    title: 'ข้อมูลตัวตนนี้ถูกใช้ยืนยันกับบัญชีอื่นแล้ว',
    body: 'ระบบอนุญาตให้ยืนยันตัวตน 1 บุคคลต่อ 1 บัญชีเพื่อความยุติธรรมของงานวิจัยและการถอนรางวัล หากคุณต้องการกู้คืนบัญชีเดิมหรือตรวจสอบสิทธิ์ กรุณาติดต่อฝ่ายสนับสนุน',
    canRetry: false,
  },
  liveness_failed: {
    title: 'ไม่ผ่านการตรวจจับใบหน้าจริง',
    body: 'กรุณาถ่ายภาพใบหน้าตรงในบริเวณที่มีแสงสว่างเพียงพอ ไม่สวมแว่นกันแดด หมวก หรือหน้ากากอนามัย และถือกล้องให้นิ่งขณะถ่ายภาพ',
    canRetry: true,
  },
  face_mismatch: {
    title: 'ใบหน้าไม่ตรงกับภาพบนบัตรประชาชน',
    body: 'ระบบไม่สามารถเทียบใบหน้าของคุณกับภาพบนบัตรประชาชนได้อย่างชัดเจน กรุณาใช้บัตรประชาชนของตนเองและถ่ายภาพในที่สว่าง',
    canRetry: true,
  },
  document_unreadable: {
    title: 'ภาพบัตรประชาชนไม่ชัดเจน',
    body: 'ไม่สามารถอ่านข้อมูลบนบัตรประชาชนได้ครบถ้วน กรุณาวางบัตรในที่สว่าง ไม่มีแสงสะท้อน และให้เห็นขอบบัตรครบทั้ง 4 มุม',
    canRetry: true,
  },
  provider_declined: {
    title: 'การยืนยันตัวตนไม่ผ่านการอนุมัติ',
    body: 'ผู้ให้บริการยืนยันตัวตนไม่สามารถอนุมัติคำขอนี้ได้ กรุณาตรวจสอบความคมชัดของเอกสารและลองทำรายการใหม่อีกครั้ง',
    canRetry: true,
  },
  session_expired: {
    title: 'รายการยืนยันตัวตนหมดอายุแล้ว',
    body: 'ระยะเวลาการยืนยันตัวตนเดิมสิ้นสุดลงแล้ว กรุณาเริ่มขั้นตอนยืนยันตัวตนใหม่อีกครั้ง',
    canRetry: true,
  },
  verification_failed: {
    title: 'ยังไม่สามารถยืนยันตัวตนได้สำเร็จ',
    body: 'เกิดข้อขัดข้องระหว่างการตรวจสอบข้อมูล กรุณาเตรียมบัตรประชาชนตัวจริงและลองดำเนินการใหม่อีกครั้ง',
    canRetry: true,
  },
};

function formatThaiTimestamp(iso: string | null): string | null {
  if (!iso) return null;
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return null;
  return new Date(parsed).toLocaleString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Bangkok',
  });
}

function formatThaiDate(iso: string | null): string | null {
  if (!iso) return null;
  const parsed = Date.parse(iso);
  if (!Number.isFinite(parsed)) return null;
  return new Date(parsed).toLocaleDateString('th-TH', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Bangkok',
  });
}

function providerLabelOf(provider: string | null, fallback: string | null): string {
  if (provider && PROVIDER_DISPLAY_NAMES[provider]) {
    return PROVIDER_DISPLAY_NAMES[provider];
  }
  return fallback ?? 'ระบบยืนยันตัวตน eKYC';
}

function getPreCheckTips(mode: IdentityVerificationReadiness['mode']): string[] {
  if (mode === 'thaid_rp') {
    return [
      'เตรียมแอปพลิเคชัน ThaID ที่ลงทะเบียนและเปิดใช้งานเรียบร้อยแล้วบนมือถือของคุณ',
      'ตรวจสอบการเชื่อมต่ออินเทอร์เน็ตให้พร้อมสำหรับการยืนยันสิทธิ์ผ่านระบบกรมการปกครอง',
      'เมื่อยืนยันสิทธิ์เสร็จสิ้น ระบบจะพากลับมาที่หน้าตอบดีโดยอัตโนมัติ',
    ];
  }
  return [
    'เตรียมบัตรประชาชนตัวจริงที่ยังไม่หมดอายุ และอยู่ในบริเวณที่มีแสงสว่างเพียงพอ',
    'เตรียมถ่ายภาพใบหน้าตรง โดยไม่สวมแว่นกันแดด หมวก หรือหน้ากากอนามัย',
    'ใช้เวลาประมาณ 1–2 นาที เมื่อเสร็จสิ้นระบบจะพากลับมาอัปเดตสถานะที่หน้านี้อัตโนมัติ',
  ];
}

function buildFallbackSummary(currentStatus?: string): UserIdentitySummary {
  const status =
    currentStatus === 'pending' ||
    currentStatus === 'manual_review' ||
    currentStatus === 'verified' ||
    currentStatus === 'rejected' ||
    currentStatus === 'expired'
      ? currentStatus
      : 'unverified';
  return {
    status,
    isVerifiedByLiveProvider: false,
    provider: null,
    verifiedAt: null,
    expiresAt: null,
    rejectionReason: null,
    pendingSessionId: null,
  };
}

export function IdentityVerificationCardWithRefresh(
  props: Omit<IdentityVerificationCardProps, 'onStatusRefresh'>,
) {
  const router = useRouter();
  const handleRefresh = useCallback(() => {
    router.refresh();
  }, [router]);
  return <IdentityVerificationCard {...props} onStatusRefresh={handleRefresh} />;
}

export function IdentityVerificationCard({
  readiness,
  initialSummary,
  currentStatus,
  isReturnFlow = false,
  returnSessionId = null,
  onStatusRefresh,
}: IdentityVerificationCardProps) {
  const resolvedInitialSummary =
    initialSummary ?? buildFallbackSummary(currentStatus);
  const [summary, setSummary] = useState<UserIdentitySummary>(
    resolvedInitialSummary,
  );
  const [actionState, setActionState] = useState<'idle' | 'loading' | 'error' | 'expired'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState('');
  const [pollExhausted, setPollExhausted] = useState(false);
  const [showRetryWizard, setShowRetryWizard] = useState(false);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [dialogConsent, setDialogConsent] = useState(false);

  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const mountedRef = useRef(true);
  const statusRef = useRef(summary.status);

  useEffect(() => {
    statusRef.current = summary.status;
  }, [summary.status]);

  useEffect(() => {
    if (initialSummary) {
      setSummary(initialSummary);
    }
  }, [initialSummary]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Synchronize native <dialog> element with React state for Escape / backdrop / focus management.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (dialogOpen && !dialog.open) {
      dialog.showModal();
    } else if (!dialogOpen && dialog.open) {
      dialog.close();
    }
  }, [dialogOpen]);

  const isVerified =
    summary.status === 'verified' && summary.isVerifiedByLiveProvider;
  const isPending =
    summary.status === 'pending' || summary.status === 'manual_review';
  const isRejectedOrExpired =
    summary.status === 'rejected' || summary.status === 'expired';
  const shouldShowPendingSync =
    !isVerified &&
    !showRetryWizard &&
    (isPending || (isReturnFlow && !isRejectedOrExpired && !pollExhausted));

  const cleanReturnQueryParams = useCallback(() => {
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    let changed = false;
    for (const key of ['kyc_return', 'verificationSessionId', 'sessionId']) {
      if (url.searchParams.has(key)) {
        url.searchParams.delete(key);
        changed = true;
      }
    }
    if (changed) {
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
  }, []);

  useEffect(() => {
    if (isVerified && isReturnFlow) {
      cleanReturnQueryParams();
    }
  }, [cleanReturnQueryParams, isReturnFlow, isVerified]);

  const syncStatusOnce = useCallback(
    async (allowProviderSync: boolean): Promise<UserIdentitySummary | null> => {
      if (!mountedRef.current) return null;
      setSyncing(true);
      setSyncMessage('');

      const params = new URLSearchParams();
      if (allowProviderSync && readiness.enabled && readiness.mode === 'didit') {
        params.set('sync', '1');
        const targetSession = returnSessionId ?? summary.pendingSessionId;
        if (targetSession) {
          params.set('verificationSessionId', targetSession);
        }
      }

      const query = params.toString();
      const result = await apiRequest<StatusApiPayload>(
        `/api/v1/identity/status${query ? `?${query}` : ''}`,
        { method: 'GET', timeoutMs: 15_000 },
      );

      if (!mountedRef.current) return null;
      setSyncing(false);

      if (!result.ok) {
        if (result.error.code === 'ERR_UNAUTHENTICATED') {
          setSyncMessage('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
        } else {
          setSyncMessage('ยังไม่สามารถซิงก์สถานะได้ในขณะนี้ กรุณากดตรวจสอบอีกครั้ง');
        }
        return null;
      }

      const next: UserIdentitySummary = {
        status: result.data.status,
        isVerifiedByLiveProvider: result.data.isVerifiedByLiveProvider,
        provider: result.data.provider,
        verifiedAt: result.data.verifiedAt,
        expiresAt: result.data.expiresAt,
        rejectionReason: result.data.rejectionReason,
        pendingSessionId: result.data.pendingSessionId,
      };

      const changedToTerminal =
        (next.status === 'verified' && next.isVerifiedByLiveProvider) ||
        next.status === 'rejected' ||
        next.status === 'expired';

      setSummary(next);

      if (changedToTerminal) {
        cleanReturnQueryParams();
        onStatusRefresh?.();
      } else if (next.status !== statusRef.current) {
        onStatusRefresh?.();
      }

      return next;
    },
    [
      cleanReturnQueryParams,
      onStatusRefresh,
      readiness.enabled,
      readiness.mode,
      returnSessionId,
      summary.pendingSessionId,
    ],
  );

  // Bounded automatic polling when returning from Didit or while status is pending/manual_review.
  useEffect(() => {
    const canAutoPoll =
      !isVerified &&
      readiness.enabled &&
      readiness.mode === 'didit' &&
      (isReturnFlow || isPending);

    if (!canAutoPoll) return;

    let cancelled = false;
    let timerId: number | null = null;
    let attemptIndex = 0;

    const runStep = async () => {
      if (cancelled || !mountedRef.current) return;
      const latest = await syncStatusOnce(true);
      if (cancelled || !mountedRef.current) return;

      const reachedTerminal =
        latest &&
        ((latest.status === 'verified' && latest.isVerifiedByLiveProvider) ||
          latest.status === 'rejected' ||
          latest.status === 'expired');

      if (reachedTerminal) return;

      attemptIndex += 1;
      if (attemptIndex >= POLL_DELAYS_MS.length) {
        setPollExhausted(true);
        return;
      }

      timerId = window.setTimeout(() => {
        void runStep();
      }, POLL_DELAYS_MS[attemptIndex]);
    };

    timerId = window.setTimeout(() => {
      void runStep();
    }, POLL_DELAYS_MS[0]);

    return () => {
      cancelled = true;
      if (timerId !== null) window.clearTimeout(timerId);
    };
  }, [isPending, isReturnFlow, isVerified, readiness.enabled, readiness.mode, syncStatusOnce]);

  async function handleLaunchHostedSession() {
    if (!readiness.enabled || actionState === 'loading') return;
    setActionState('loading');
    setErrorMessage('');

    const result = await apiRequest<{
      mode: string;
      authorizationUrl?: string;
      alreadyVerified?: boolean;
      isMock: boolean;
    }>('/api/v1/identity/sessions', {
      method: 'POST',
      timeoutMs: 15_000,
      body: JSON.stringify({
        callbackUrl: new URL('/kyc', window.location.origin).href,
      }),
    });

    if (!mountedRef.current) return;

    if (!result.ok) {
      if (result.error.code === 'ERR_UNAUTHENTICATED') {
        setActionState('expired');
        setErrorMessage('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
      } else {
        setActionState('error');
        setErrorMessage(
          'ไม่สามารถเริ่มการยืนยันตัวตนได้ในขณะนี้ กรุณาตรวจสอบสถานะแล้วลองใหม่อีกครั้ง',
        );
      }
      return;
    }

    if (result.data.alreadyVerified) {
      setDialogOpen(false);
      setActionState('idle');
      await syncStatusOnce(false);
      return;
    }

    if (
      result.data.isMock === false &&
      typeof result.data.authorizationUrl === 'string' &&
      result.data.authorizationUrl.startsWith('https://')
    ) {
      window.location.assign(result.data.authorizationUrl);
      return;
    }

    setActionState('error');
    setErrorMessage('ไม่สามารถเชื่อมต่อปลายทางการยืนยันตัวตนได้ กรุณาลองใหม่ภายหลัง');
  }

  function openPreCheckDialog() {
    setErrorMessage('');
    setActionState('idle');
    setDialogConsent(false);
    setDialogOpen(true);
  }

  function handleIappCompleted(nextSummary: UserIdentitySummary) {
    setSummary(nextSummary);
    setShowRetryWizard(false);
    onStatusRefresh?.();
  }

  // 1. VERIFIED STATE
  if (isVerified) {
    const verifiedTimeLabel = formatThaiTimestamp(summary.verifiedAt);
    const expiresDateLabel = formatThaiDate(summary.expiresAt);
    return (
      <div className="kyc-action">
        <div className="kyc-verified-box" role="status">
          <div className="kyc-verified-head">
            <span className="kyc-verified-icon" aria-hidden="true">
              <Icon name="privacy" size={20} />
            </span>
            <div>
              <strong>ยืนยันตัวตนเรียบร้อยแล้ว</strong>
              <p>
                บัญชีของคุณผ่านการยืนยันตัวตนและเกณฑ์อายุ 20 ปีขึ้นไป พร้อมใช้งานทุกฟีเจอร์และการถอนเงินรางวัล
              </p>
            </div>
          </div>
          <dl className="kyc-verified-meta">
            <div>
              <dt>ผู้ให้บริการยืนยันตัวตน</dt>
              <dd>{providerLabelOf(summary.provider, readiness.providerLabel)}</dd>
            </div>
            {verifiedTimeLabel && (
              <div>
                <dt>ยืนยันเมื่อ</dt>
                <dd>{verifiedTimeLabel} น.</dd>
              </div>
            )}
            {expiresDateLabel && (
              <div>
                <dt>สถานะมีผลถึง</dt>
                <dd>{expiresDateLabel}</dd>
              </div>
            )}
          </dl>
        </div>
      </div>
    );
  }

  // 2. PENDING / MANUAL REVIEW / RETURN SYNC STATE
  if (shouldShowPendingSync) {
    const isManualReview = summary.status === 'manual_review';
    return (
      <div className="kyc-action">
        <div className="kyc-pending-box" role="status" aria-live="polite">
          <div className="kyc-pending-head">
            <span className="kyc-pending-pulse" aria-hidden="true" />
            <div>
              <strong>
                {isManualReview
                  ? 'อยู่ระหว่างการตรวจสอบเพิ่มเติม'
                  : 'กำลังตรวจสอบผลการยืนยันตัวตน'}
              </strong>
              <p>
                {isManualReview
                  ? 'คำขอยืนยันตัวตนของคุณอยู่ระหว่างการตรวจทานเพิ่มเติม ระบบจะอัปเดตสถานะให้อัตโนมัติทันทีที่ผลออก'
                  : 'ระบบกำลังซิงก์ผลการตรวจสอบจากผู้ให้บริการ สถานะจะอัปเดตให้อัตโนมัติโดยไม่ต้องรีเฟรชหน้า'}
              </p>
            </div>
          </div>

          {syncMessage && (
            <p className="kyc-alert kyc-alert-info" role="status">
              {syncMessage}
            </p>
          )}

          <button
            type="button"
            className="kyc-btn-secondary"
            disabled={syncing}
            aria-busy={syncing || undefined}
            onClick={() => void syncStatusOnce(true)}
          >
            <Icon name="refresh" size={16} />
            <span>{syncing ? 'กำลังตรวจสอบสถานะ…' : 'ตรวจสอบสถานะอีกครั้ง'}</span>
          </button>

          {!isManualReview && readiness.enabled && (
            <button
              type="button"
              className="kyc-btn-primary"
              disabled={actionState === 'loading'}
              aria-busy={actionState === 'loading' || undefined}
              onClick={() => {
                if (readiness.mode === 'iapp') {
                  setShowRetryWizard(true);
                } else {
                  openPreCheckDialog();
                }
              }}
            >
              <span>เริ่มยืนยันตัวตนอีกครั้ง</span>
              <Icon name="arrow" size={17} />
            </button>
          )}
        </div>

        {!isManualReview && readiness.enabled && readiness.flowType === 'hosted' && (
          <PreCheckDialog
            dialogRef={dialogRef}
            mode={readiness.mode}
            providerLabel={providerLabelOf(readiness.mode, readiness.providerLabel)}
            consentChecked={dialogConsent}
            onConsentChange={setDialogConsent}
            loading={actionState === 'loading'}
            errorMessage={errorMessage}
            onClose={() => setDialogOpen(false)}
            onConfirm={() => void handleLaunchHostedSession()}
          />
        )}
      </div>
    );
  }

  // 3. REJECTED / EXPIRED STATE
  if (isRejectedOrExpired && !showRetryWizard) {
    const reasonKey: KycRejectionReason =
      summary.rejectionReason ??
      (summary.status === 'expired' ? 'session_expired' : 'verification_failed');
    const copy = REJECTION_COPY[reasonKey] ?? REJECTION_COPY.verification_failed;

    return (
      <div className="kyc-action">
        <div className="kyc-rejected-box" role="alert">
          <div className="kyc-rejected-head">
            <span className="kyc-rejected-icon" aria-hidden="true">
              <Icon name="alert" size={20} />
            </span>
            <div>
              <strong>{copy.title}</strong>
              <p>{copy.body}</p>
            </div>
          </div>

          {copy.canRetry ? (
            readiness.enabled ? (
              <button
                type="button"
                className="kyc-btn-primary"
                onClick={() => {
                  if (readiness.mode === 'iapp') {
                    setShowRetryWizard(true);
                  } else {
                    openPreCheckDialog();
                  }
                }}
              >
                <span>ลองยืนยันตัวตนใหม่อีกครั้ง</span>
                <Icon name="arrow" size={17} />
              </button>
            ) : (
              <div className="kyc-gate-notice" role="status">
                <strong>ระบบยืนยันตัวตนด้วยบัตรประชาชนปิดปรับปรุงชั่วคราว</strong>
                <p>
                  ขณะนี้อยู่ระหว่างการเชื่อมต่อและตรวจสอบมาตรฐานความปลอดภัยของผู้ให้บริการ
                  เมื่อระบบพร้อมใช้งานตามปกติ คุณสามารถกลับมาทำรายการยืนยันตัวตนใหม่ได้ทันที
                </p>
              </div>
            )
          ) : (
            <div className="kyc-support-actions">
              <Link href="/privacy" className="kyc-btn-secondary">
                <span>ดูช่องทางติดต่อและนโยบายบัญชี</span>
                <Icon name="arrow" size={16} />
              </Link>
            </div>
          )}
        </div>

        {readiness.enabled && readiness.flowType === 'hosted' && (
          <PreCheckDialog
            dialogRef={dialogRef}
            mode={readiness.mode}
            providerLabel={providerLabelOf(readiness.mode, readiness.providerLabel)}
            consentChecked={dialogConsent}
            onConsentChange={setDialogConsent}
            loading={actionState === 'loading'}
            errorMessage={errorMessage}
            onClose={() => setDialogOpen(false)}
            onConfirm={() => void handleLaunchHostedSession()}
          />
        )}
      </div>
    );
  }

  // 4. UNVERIFIED (OR RETRYING) — EMBEDDED iAPP FLOW
  if (readiness.enabled && readiness.mode === 'iapp') {
    return (
      <div className="kyc-action">
        <EmbeddedIappKycFlow onCompleted={handleIappCompleted} />
      </div>
    );
  }

  // 5. UNVERIFIED — HOSTED FLOWS (Didit / ThaID RP / eKYC Vendor)
  if (readiness.enabled) {
    const providerName = providerLabelOf(readiness.mode, readiness.providerLabel);
    const launchButtonLabel =
      readiness.mode === 'thaid_rp'
        ? 'เริ่มยืนยันตัวตนผ่าน ThaID'
        : 'เริ่มยืนยันตัวตนด้วยบัตรประชาชน';

    return (
      <div className="kyc-action">
        <button
          type="button"
          className="kyc-btn-primary"
          onClick={openPreCheckDialog}
          disabled={actionState === 'loading'}
          aria-busy={actionState === 'loading' || undefined}
        >
          <span>{launchButtonLabel}</span>
          <Icon name="arrow" size={17} />
        </button>

        <p className="kyc-provider-caption">
          เชื่อมต่ออย่างปลอดภัยผ่าน {providerName} · ใช้เวลาประมาณ 1–2 นาที
        </p>

        {(actionState === 'error' || actionState === 'expired') && errorMessage && !dialogOpen && (
          <p role="alert" className="kyc-alert kyc-alert-error">
            {errorMessage}
          </p>
        )}

        <PreCheckDialog
          dialogRef={dialogRef}
          mode={readiness.mode}
          providerLabel={providerName}
          consentChecked={dialogConsent}
          onConsentChange={setDialogConsent}
          loading={actionState === 'loading'}
          errorMessage={errorMessage}
          onClose={() => setDialogOpen(false)}
          onConfirm={() => void handleLaunchHostedSession()}
        />
      </div>
    );
  }

  // 6. GRACEFUL DISABLED STATE (Production-grade calm copy, zero forbidden words, zero yellow banner)
  return (
    <div className="kyc-action">
      <button type="button" className="kyc-btn-primary" disabled>
        <span>เริ่มยืนยันตัวตนด้วยบัตรประชาชน</span>
        <Icon name="arrow" size={17} />
      </button>

      <div className="kyc-gate-notice" role="status">
        <strong>การยืนยันตัวตนด้วยบัตรประชาชนถูกปิดไว้ชั่วคราว</strong>
        <p>
          ระบบอยู่ระหว่างดำเนินการขอสิทธิ์เชื่อมต่อและตรวจสอบมาตรฐานความปลอดภัยของผู้ให้บริการยืนยันตัวตน
          คุณสามารถตั้งค่าข้อมูลจับคู่แบบสอบถามให้ครบไว้ก่อนได้ เมื่อเปิดใช้งานตามปกติ ระบบจะตรวจสอบเฉพาะเกณฑ์อายุ 20 ปีขึ้นไปและรหัสป้องกันการตอบซ้ำโดยไม่จัดเก็บเลขบัตรประชาชนหรือภาพบัตร
        </p>
      </div>
    </div>
  );
}

function PreCheckDialog({
  dialogRef,
  mode,
  providerLabel,
  consentChecked,
  onConsentChange,
  loading,
  errorMessage,
  onClose,
  onConfirm,
}: {
  dialogRef: React.RefObject<HTMLDialogElement | null>;
  mode: IdentityVerificationReadiness['mode'];
  providerLabel: string;
  consentChecked: boolean;
  onConsentChange: (checked: boolean) => void;
  loading: boolean;
  errorMessage: string;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const tips = getPreCheckTips(mode);

  return (
    <dialog
      ref={dialogRef}
      className="kyc-dialog"
      aria-labelledby="kyc-precheck-title"
      onCancel={(e) => {
        e.preventDefault();
        if (!loading) onClose();
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current && !loading) {
          onClose();
        }
      }}
    >
      <div className="kyc-dialog-head">
        <div>
          <h2 id="kyc-precheck-title">เตรียมความพร้อมก่อนยืนยันตัวตน</h2>
          <p className="kyc-dialog-sub">เชื่อมต่ออย่างปลอดภัยผ่าน {providerLabel}</p>
        </div>
        <button
          type="button"
          className="kyc-close"
          aria-label="ปิดหน้าต่าง"
          disabled={loading}
          onClick={onClose}
        >
          ×
        </button>
      </div>

      <ol className="kyc-dialog-steps">
        {tips.map((tip, index) => (
          <li key={tip}>
            <span aria-hidden="true">{index + 1}</span>
            <p>{tip}</p>
          </li>
        ))}
      </ol>

      <div className="kyc-privacy-inline">
        <Icon name="privacy" size={18} />
        <p>
          ตอบดีปฏิบัติตามหลักการเก็บข้อมูลเท่าที่จำเป็นตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล
          ไม่จัดเก็บภาพบัตรประชาชนและเลขบัตร 13 หลัก
        </p>
      </div>

      <label className="kyc-consent-row">
        <input
          type="checkbox"
          checked={consentChecked}
          disabled={loading}
          onChange={(e) => onConsentChange(e.target.checked)}
        />
        <span>
          ฉันรับทราบว่าข้อมูลใช้เพื่อตรวจสอบเกณฑ์อายุ 20 ปีขึ้นไปและป้องกันบัญชีซ้ำเท่านั้น
        </span>
      </label>

      {errorMessage && (
        <p role="alert" className="kyc-alert kyc-alert-error">
          {errorMessage}
        </p>
      )}

      <div className="kyc-dialog-actions">
        <button
          type="button"
          className="kyc-btn-secondary"
          disabled={loading}
          onClick={onClose}
        >
          ยกเลิก
        </button>
        <button
          type="button"
          className="kyc-btn-primary"
          disabled={loading || !consentChecked}
          aria-busy={loading || undefined}
          onClick={onConfirm}
        >
          <span>{loading ? 'กำลังเชื่อมต่อ…' : 'ไปหน้ายืนยันตัวตน'}</span>
          {!loading && <Icon name="arrow" size={16} />}
        </button>
      </div>
    </dialog>
  );
}
