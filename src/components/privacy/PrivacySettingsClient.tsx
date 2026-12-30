"use client";

import Link from "next/link";
import React, { useRef, useState } from "react";
import { Icon } from "@/components/profile-ui/WorkspaceUI";
import { apiRequest } from "@/lib/api/client";
import "./privacy.css";

export interface ErasureRequestItem {
  id: string;
  status: string;
  blocking_reasons?: string[];
  created_at: string;
}

interface ConsentSummary {
  termsVersion: string | null;
  termsAt: string | null;
  privacyVersion: string | null;
  privacyAt: string | null;
}

interface PrivacySettingsClientProps {
  userEmail: string;
  pseudonymId: string | null;
  consent: ConsentSummary;
  initialRequests: ErasureRequestItem[];
}

const ERASURE_REASONS = [
  "ไม่ต้องการใช้งานแพลตฟอร์มต่อ",
  "ต้องการจำกัดการเก็บข้อมูลส่วนบุคคล",
  "มีบัญชีอื่นที่ใช้งานอยู่แล้ว",
  "เหตุผลอื่น",
] as const;

const STATUS_LABELS: Record<string, string> = {
  REQUESTED: "รับคำขอแล้ว · รอดำเนินการ",
  PENDING_OBLIGATIONS: "รอปิดรายการค้างก่อนลบ",
  PROCESSING: "กำลังดำเนินการลบข้อมูล",
  COMPLETED: "ลบและทำให้เป็นนิรนามแล้ว",
  CANCELLED: "ยกเลิกคำขอแล้ว",
};

const BLOCKER_LABELS: Record<string, string> = {
  pending_review_rewards: "มีคำตอบที่รอตรวจสอบ",
  under_review_responses: "มีคำตอบอยู่ระหว่างตรวจคุณภาพ",
  open_appeals: "มีคำร้องอุทธรณ์ที่เปิดอยู่",
  active_withdrawals: "มีคำขอถอนเงินที่อยู่ระหว่างดำเนินการ",
};

function formatDateTime(iso: string | null) {
  if (!iso) return null;
  const parsed = Date.parse(iso);
  if (Number.isNaN(parsed)) return null;
  return new Date(parsed).toLocaleDateString("th-TH", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Asia/Bangkok",
  });
}

export function PrivacySettingsClient({
  userEmail,
  pseudonymId,
  consent,
  initialRequests,
}: PrivacySettingsClientProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [requests, setRequests] = useState<ErasureRequestItem[]>(initialRequests);
  const [modalStep, setModalStep] = useState<"reason" | "confirm" | "done">("reason");
  const [selectedReason, setSelectedReason] = useState<string>(ERASURE_REASONS[0]);
  const [extraNotes, setExtraNotes] = useState("");
  const [ackImpact, setAckImpact] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [latestCreated, setLatestCreated] = useState<ErasureRequestItem | null>(null);

  const expectedKeyword = "ลบบัญชี";
  const confirmMatched = confirmText.trim() === expectedKeyword;
  const hasActiveRequest = requests.some((r) =>
    ["REQUESTED", "PENDING_OBLIGATIONS", "PROCESSING"].includes(r.status),
  );

  function openModal() {
    setModalStep("reason");
    setSelectedReason(ERASURE_REASONS[0]);
    setExtraNotes("");
    setAckImpact(false);
    setConfirmText("");
    setError(null);
    setLatestCreated(null);
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop = 0;
    dialog.querySelector("h2")?.focus();
  }

  function closeModal() {
    dialogRef.current?.close();
  }

  async function handleSubmitErasure(event: React.FormEvent) {
    event.preventDefault();
    if (!ackImpact || !confirmMatched || submitting) return;
    setSubmitting(true);
    setError(null);

    const combinedNotes = [selectedReason, extraNotes.trim()]
      .filter(Boolean)
      .join(" — ")
      .slice(0, 500);

    const res = await apiRequest<{ request: ErasureRequestItem }>(
      "/api/v1/privacy/erasure-requests",
      {
        method: "POST",
        body: JSON.stringify(combinedNotes ? { notes: combinedNotes } : {}),
      },
    );
    setSubmitting(false);

    if (res.ok && res.data?.request) {
      const created: ErasureRequestItem = {
        ...res.data.request,
        blocking_reasons: Array.isArray(res.data.request.blocking_reasons)
          ? res.data.request.blocking_reasons
          : [],
      };
      setRequests((prev) => [created, ...prev]);
      setLatestCreated(created);
      setModalStep("done");
      return;
    }

    if (!res.ok && res.error.code === "ERR_UNAUTHENTICATED") {
      setError("เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง");
      return;
    }
    setError("ไม่สามารถส่งคำขอได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง");
  }

  const termsDate = formatDateTime(consent.termsAt);
  const privacyDate = formatDateTime(consent.privacyAt);

  return (
    <div className="pv-view">
      <header className="pv-header">
        <h1>ความเป็นส่วนตัวและข้อมูลส่วนบุคคล</h1>
        <p>
          ตรวจสอบโครงสร้างการคุ้มครองข้อมูล ประวัติการให้ความยินยอม และจัดการสิทธิส่วนบุคคลของคุณตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล
        </p>
      </header>

      {/* 1. 3-Layer Data Protection Architecture */}
      <section className="pv-card" aria-labelledby="pv-layers-heading">
        <div className="pv-card-head">
          <div>
            <h2 id="pv-layers-heading">การแยกชั้นข้อมูลเพื่อคุ้มครองความเป็นส่วนตัว</h2>
            <p>ตอบดีแยกข้อมูลระบุตัวตนออกจากคำตอบแบบสอบถามและบันทึกธุรกรรมอย่างชัดเจน</p>
          </div>
        </div>

        <div className="pv-layers">
          <div className="pv-layer">
            <span className="pv-layer-icon" aria-hidden="true">
              <Icon name="kyc" size={19} />
            </span>
            <strong>1. ข้อมูลระบุตัวตน</strong>
            <p>
              อีเมล ชื่อแสดงผล วันเกิด และข้อมูลยืนยันตัวตนถูกแยกจัดเก็บเฉพาะระบบบัญชี และจะไม่ถูกเปิดเผยแก่ผู้สร้างแบบสอบถาม
            </p>
          </div>

          <div className="pv-layer">
            <span className="pv-layer-icon pv-layer-icon-mint" aria-hidden="true">
              <Icon name="privacy" size={19} />
            </span>
            <strong>2. คำตอบแบบสอบถามแบบนามแฝง</strong>
            <p>
              คำตอบทุกชุดเชื่อมโยงผ่านรหัสนามแฝง เพื่อให้ผู้วิจัยวิเคราะห์ผลได้โดยไม่สามารถระบุตัวตนจริงของคุณ
            </p>
            {pseudonymId && (
              <span className="pv-pseudonym">รหัสนามแฝง: {pseudonymId.slice(0, 8).toUpperCase()}</span>
            )}
          </div>

          <div className="pv-layer">
            <span className="pv-layer-icon" aria-hidden="true">
              <Icon name="wallet" size={19} />
            </span>
            <strong>3. ประวัติรางวัลและบัญชี</strong>
            <p>
              รายการรับค่าตอบแทนและการถอนเงินถูกเก็บรักษาตามมาตรฐานการตรวจสอบบัญชีและระยะเวลาที่กฎหมายกำหนด
            </p>
          </div>
        </div>
      </section>

      {/* 2. Consent Records & PDPA Rights */}
      <div className="pv-grid">
        <section className="pv-card" aria-labelledby="pv-consent-heading">
          <div className="pv-card-head">
            <div>
              <h2 id="pv-consent-heading">เอกสารทางกฎหมายและความยินยอม</h2>
              <p>ประวัติการรับทราบข้อกำหนดและนโยบายของบัญชี {userEmail}</p>
            </div>
          </div>

          <div className="pv-list">
            <div className="pv-row">
              <div>
                <strong>ข้อกำหนดการใช้บริการ</strong>
                <small>
                  {consent.termsVersion
                    ? `เวอร์ชัน ${consent.termsVersion}${termsDate ? ` · ยอมรับเมื่อ ${termsDate}` : ""}`
                    : "มีผลบังคับใช้กับบัญชีของคุณ"}
                </small>
              </div>
              <Link href="/terms" className="pv-row-link">อ่านฉบับเต็ม →</Link>
            </div>

            <div className="pv-row">
              <div>
                <strong>ประกาศความเป็นส่วนตัว</strong>
                <small>
                  {consent.privacyVersion
                    ? `เวอร์ชัน ${consent.privacyVersion}${privacyDate ? ` · รับทราบเมื่อ ${privacyDate}` : ""}`
                    : "รายละเอียดการเก็บ ใช้ และคุ้มครองข้อมูลส่วนบุคคล"}
                </small>
              </div>
              <Link href="/privacy" className="pv-row-link">อ่านฉบับเต็ม →</Link>
            </div>

            <div className="pv-row">
              <div>
                <strong>นโยบายคุกกี้</strong>
                <small>การใช้งานคุกกี้ที่จำเป็นต่อความปลอดภัยและการเข้าสู่ระบบ</small>
              </div>
              <Link href="/cookies" className="pv-row-link">อ่านฉบับเต็ม →</Link>
            </div>

            <div className="pv-row">
              <div>
                <strong>นโยบายการคืนเงิน</strong>
                <small>เงื่อนไขงบประมาณโครงการ ค่าตอบแทน และการคืนยอดคงเหลือ</small>
              </div>
              <Link href="/refund" className="pv-row-link">อ่านฉบับเต็ม →</Link>
            </div>
          </div>
        </section>

        <section className="pv-card" aria-labelledby="pv-rights-heading">
          <div className="pv-card-head">
            <div>
              <h2 id="pv-rights-heading">สิทธิของคุณตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล</h2>
              <p>จัดการข้อมูลส่วนบุคคลและการยินยอมของคุณได้โดยตรง</p>
            </div>
          </div>

          <div className="pv-list">
            <div className="pv-row">
              <div>
                <strong>สิทธิแก้ไขข้อมูลให้เป็นปัจจุบัน</strong>
                <small>ปรับปรุงข้อมูลจับคู่แบบสอบถามได้ตลอดเวลา และแก้ไขชื่อแสดงผลได้ที่หน้าโปรไฟล์</small>
              </div>
              <Link href="/onboarding?from=/privacy-settings" prefetch={false} className="pv-row-link">
                ตั้งค่าข้อมูลจับคู่แบบสอบถาม →
              </Link>
            </div>

            <div className="pv-row">
              <div>
                <strong>สิทธิตรวจสอบประวัติการเข้าร่วม</strong>
                <small>ดูประวัติการส่งคำตอบ รางวัล และสถานะคำร้องอุทธรณ์ทั้งหมด</small>
              </div>
              <Link href="/history" className="pv-row-link">ดูประวัติ →</Link>
            </div>

            <div className="pv-row">
              <div>
                <strong>สิทธิถอนความยินยอมรายแบบสอบถาม</strong>
                <small>คุณสามารถถอนความยินยอมและลบร่างคำตอบได้ทุกเมื่อก่อนกดส่งคำตอบในแต่ละชุด</small>
              </div>
            </div>

            <div className="pv-row">
              <div>
                <strong>สิทธิขอลบหรือทำให้เป็นข้อมูลนิรนาม</strong>
                <small>ยื่นคำขอลบข้อมูลระบุตัวตนและปิดบัญชีได้ในส่วนด้านล่าง</small>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* 3. Erasure Request History */}
      {requests.length > 0 && (
        <section className="pv-card" aria-labelledby="pv-history-heading">
          <div className="pv-card-head">
            <div>
              <h2 id="pv-history-heading">ประวัติคำขอลบข้อมูลบัญชี</h2>
              <p>ติดตามความคืบหน้าและเงื่อนไขรายการค้างของคำขอที่คุณยื่นไว้</p>
            </div>
          </div>

          <div>
            {requests.map((req) => {
              const badgeClass =
                req.status === "COMPLETED"
                  ? "pv-req-badge pv-req-badge-done"
                  : req.status === "PENDING_OBLIGATIONS"
                    ? "pv-req-badge pv-req-badge-blocked"
                    : "pv-req-badge";
              return (
                <div key={req.id} className="pv-req-row">
                  <div>
                    <strong>คำขอ #{req.id.slice(0, 8).toUpperCase()}</strong>
                    <small className="block text-xs text-[var(--tb-text-secondary)]">
                      ยื่นคำขอเมื่อ {formatDateTime(req.created_at) ?? req.created_at}
                    </small>
                    {req.blocking_reasons && req.blocking_reasons.length > 0 && (
                      <div className="pv-blockers">
                        {req.blocking_reasons.map((reason) => (
                          <span key={reason} className="pv-blocker-chip">
                            {BLOCKER_LABELS[reason] ?? reason}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <span className={badgeClass}>{STATUS_LABELS[req.status] ?? req.status}</span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* 4. Danger Zone: Structured Account Deletion */}
      <section className="pv-danger-card" aria-labelledby="pv-danger-heading">
        <div className="pv-danger-head">
          <div>
            <h2 id="pv-danger-heading">ขอลบข้อมูลส่วนบุคคลและปิดบัญชี</h2>
            <p>
              เมื่อส่งคำขอ ระบบจะตรวจสอบรายการค้างทั้งหมด ทั้งคำตอบรอตรวจ คำร้องอุทธรณ์ และคำขอถอนเงิน ก่อนดำเนินการลบข้อมูลระบุตัวตนและตัดความเชื่อมโยงคำตอบให้เป็นข้อมูลนิรนามอย่างถาวร
            </p>
          </div>
          <button
            type="button"
            className="pv-danger-btn"
            disabled={hasActiveRequest}
            onClick={openModal}
          >
            {hasActiveRequest ? "มีคำขอลบข้อมูลอยู่ระหว่างดำเนินการ" : "เริ่มขั้นตอนขอลบข้อมูลบัญชี"}
          </button>
        </div>

        <div className="pv-impact-list">
          <div className="pv-impact-item">
            <strong>ลบข้อมูลระบุตัวตน</strong>
            <small>ชื่อ อีเมล โปรไฟล์ และข้อมูลบัญชีจะถูกลบออกจากระบบอย่างถาวร</small>
          </div>
          <div className="pv-impact-item">
            <strong>ตัดความเชื่อมโยงคำตอบ</strong>
            <small>คำตอบวิจัยเดิมจะถูกทำให้เป็นข้อมูลนิรนามถาวร ไม่สามารถระบุตัวคุณได้</small>
          </div>
          <div className="pv-impact-item">
            <strong>เก็บเฉพาะบันทึกตามกฎหมาย</strong>
            <small>บันทึกธุรกรรมทางการเงินจะคงไว้เท่าที่จำเป็นตามกำหนดกฎหมาย</small>
          </div>
        </div>
      </section>

      {/* Multi-step Confirmation Modal */}
      <dialog ref={dialogRef} className="pv-dialog" aria-labelledby="pv-dialog-title">
        <div className="pv-dialog-head">
          <div>
            <span className="pv-step-indicator">
              {modalStep === "reason"
                ? "ขั้นตอนที่ 1 จาก 2"
                : modalStep === "confirm"
                  ? "ขั้นตอนที่ 2 จาก 2"
                  : "บันทึกคำขอเรียบร้อย"}
            </span>
            <h2 id="pv-dialog-title" tabIndex={-1}>
              {modalStep === "reason"
                ? "ตรวจสอบผลกระทบก่อนปิดบัญชี"
                : modalStep === "confirm"
                  ? "ยืนยันการส่งคำขอลบข้อมูลบัญชี"
                  : "ได้รับคำขอลบข้อมูลของคุณแล้ว"}
            </h2>
          </div>
          <button type="button" className="pv-close" aria-label="ปิด" onClick={closeModal}>
            ×
          </button>
        </div>

        {modalStep === "reason" && (
          <div className="pv-dialog-body">
            <p className="text-sm text-[var(--tb-text-secondary)]">
              การปิดบัญชีจะทำให้คุณไม่สามารถเข้าถึงร่างแบบสอบถาม ประวัติการตอบ และยอดคงเหลือเดิมได้อีก กรุณาเลือกเหตุผลเพื่อช่วยให้เราปรับปรุงบริการ
            </p>

            <div className="pv-reasons" role="radiogroup" aria-label="เหตุผลในการขอลบข้อมูลบัญชี">
              {ERASURE_REASONS.map((reason) => (
                <label key={reason} className="pv-reason">
                  <input
                    type="radio"
                    name="erasure-reason"
                    checked={selectedReason === reason}
                    onChange={() => setSelectedReason(reason)}
                  />
                  <span>{reason}</span>
                </label>
              ))}
            </div>

            <label className="grid gap-1.5 text-sm font-medium">
              <span>รายละเอียดเพิ่มเติม</span>
              <textarea
                rows={2}
                maxLength={300}
                className="pv-textarea"
                placeholder="ระบุข้อเสนอแนะหรือรายละเอียดเพิ่มเติม..."
                value={extraNotes}
                onChange={(e) => setExtraNotes(e.target.value)}
              />
            </label>

            <div className="pv-dialog-actions">
              <button type="button" className="pv-ghost-btn" onClick={closeModal}>
                ยกเลิก
              </button>
              <button
                type="button"
                className="pv-next-btn"
                onClick={() => {
                  setError(null);
                  setModalStep("confirm");
                }}
              >
                ถัดไปเพื่อยืนยัน →
              </button>
            </div>
          </div>
        )}

        {modalStep === "confirm" && (
          <form className="pv-dialog-body" onSubmit={handleSubmitErasure}>
            <div className="pv-confirm-box">
              <p className="text-sm text-[var(--status-error-text)]">
                คำขอลบข้อมูลของบัญชี <strong>{userEmail || "ของคุณ"}</strong> ไม่สามารถยกเลิกได้หลังจากระบบดำเนินการลบเสร็จสิ้น
              </p>
              <label className="pv-check">
                <input
                  type="checkbox"
                  checked={ackImpact}
                  disabled={submitting}
                  onChange={(e) => setAckImpact(e.target.checked)}
                />
                <span>ฉันเข้าใจผลกระทบทั้งหมดและยืนยันว่าต้องการลบข้อมูลและปิดบัญชีนี้</span>
              </label>
            </div>

            <label className="grid gap-1.5 text-sm font-medium">
              <span>
                พิมพ์คำว่า <strong className="text-[var(--status-error-text)]">{expectedKeyword}</strong> เพื่อยืนยัน
              </span>
              <input
                type="text"
                autoComplete="off"
                className="pv-input"
                placeholder={expectedKeyword}
                disabled={submitting}
                value={confirmText}
                onChange={(e) => setConfirmText(e.target.value)}
              />
            </label>

            {error && <p role="alert" className="pv-error">{error}</p>}

            <div className="pv-dialog-actions">
              <button
                type="button"
                className="pv-ghost-btn"
                disabled={submitting}
                onClick={() => setModalStep("reason")}
              >
                ← ย้อนกลับ
              </button>
              <button
                type="submit"
                className="pv-danger-btn pv-danger-btn-solid"
                disabled={!ackImpact || !confirmMatched || submitting}
              >
                {submitting ? "กำลังส่งคำขอ..." : "ยืนยันส่งคำขอลบข้อมูลบัญชี"}
              </button>
            </div>
          </form>
        )}

        {modalStep === "done" && latestCreated && (
          <div className="pv-dialog-body">
            <div className="pv-success-box">
              <strong>เลขที่คำขอ #{latestCreated.id.slice(0, 8).toUpperCase()}</strong>
              <p className="text-sm text-[var(--tb-text-secondary)]">
                สถานะปัจจุบัน: <strong>{STATUS_LABELS[latestCreated.status] ?? latestCreated.status}</strong>
              </p>
              <p className="text-sm text-[var(--tb-text-secondary)]">
                {latestCreated.status === "PENDING_OBLIGATIONS"
                  ? "บัญชีของคุณยังมีรายการที่อยู่ระหว่างดำเนินการ ระบบจะดำเนินการลบให้ทันทีเมื่อรายการค้างทั้งหมดเสร็จสิ้น"
                  : "ระบบได้รับคำขอของคุณเรียบร้อยแล้ว คุณสามารถตรวจสอบสถานะได้ในหน้าประวัติคำขอด้านล่าง"}
              </p>
            </div>
            <div className="pv-dialog-actions">
              <button type="button" className="pv-next-btn" onClick={closeModal}>
                ปิดหน้าต่าง
              </button>
            </div>
          </div>
        )}
      </dialog>
    </div>
  );
}
