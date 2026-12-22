'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { apiRequest } from '@/lib/api/client';
import { useConfirmation } from './ConfirmDialog';
import { formatBaht } from './collector-meta';

interface ProjectLifecycleActionsProps {
  projectId: string;
  status: string;
  onStatusChange?: (nextStatus: string, releasedSatang: number) => void;
}

export function ProjectLifecycleActions({
  projectId,
  status,
  onStatusChange,
}: ProjectLifecycleActionsProps) {
  const router = useRouter();
  const { ask, dialog } = useConfirmation();
  const [currentStatus, setCurrentStatus] = useState(status);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    null,
  );

  const canPause = currentStatus === 'PUBLISHED';
  const canResume = currentStatus === 'PAUSED';
  const canClose = currentStatus === 'PUBLISHED' || currentStatus === 'PAUSED';

  if (!canPause && !canResume && !canClose) {
    return null;
  }

  async function runAction(action: 'pause' | 'resume' | 'close') {
    setBusy(true);
    setFeedback(null);
    const res = await apiRequest<{
      status: string;
      releasedSatang: number;
    }>(`/api/v1/my-surveys/${projectId}/status`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    setBusy(false);

    if (!res.ok) {
      setFeedback({
        tone: 'error',
        text: 'ไม่สามารถเปลี่ยนสถานะโครงการได้ กรุณารีเฟรชและลองใหม่อีกครั้ง',
      });
      return;
    }

    const next = res.data.status;
    setCurrentStatus(next);
    if (action === 'pause') {
      setFeedback({
        tone: 'success',
        text: 'พักรับคำตอบชั่วคราวแล้ว ผู้ตอบจะไม่เห็นแบบสอบถามนี้จนกว่าคุณจะเปิดรับคำตอบต่อ',
      });
    } else if (action === 'resume') {
      setFeedback({
        tone: 'success',
        text: 'เปิดรับคำตอบต่อเรียบร้อยแล้ว',
      });
    } else {
      const releaseText =
        res.data.releasedSatang > 0
          ? ` คืนงบส่วนที่ยังไม่ได้ใช้ ${formatBaht(res.data.releasedSatang)} กลับเข้ายอดพร้อมใช้ของโครงการแล้ว`
          : '';
      setFeedback({
        tone: 'success',
        text: `ปิดรับคำตอบโครงการเรียบร้อยแล้ว${releaseText}`,
      });
    }

    onStatusChange?.(next, res.data.releasedSatang);
    router.refresh();
  }

  return (
    <>
      {canPause && (
        <button
          type="button"
          className="cp-btn-secondary"
          disabled={busy}
          onClick={() =>
            ask({
              title: 'พักรับคำตอบชั่วคราว?',
              description:
                'แบบสอบถามจะถูกซ่อนจากรายการผู้ตอบชั่วคราว งบประมาณที่กันไว้จะยังคงอยู่และคุณสามารถกดเปิดรับคำตอบต่อได้ทุกเมื่อ',
              action: 'ยืนยันพักชั่วคราว',
              onConfirm: () => void runAction('pause'),
            })
          }
        >
          พักชั่วคราว
        </button>
      )}

      {canResume && (
        <button
          type="button"
          className="cp-btn-primary"
          disabled={busy}
          onClick={() =>
            ask({
              title: 'เปิดรับคำตอบต่อ?',
              description:
                'แบบสอบถามจะกลับไปแสดงในรายการผู้ตอบตามกลุ่มเป้าหมายและโควตาที่เหลืออยู่ทันที',
              action: 'เปิดรับคำตอบต่อ',
              onConfirm: () => void runAction('resume'),
            })
          }
        >
          เปิดรับคำตอบต่อ
        </button>
      )}

      {canClose && (
        <button
          type="button"
          className="cp-btn-danger-outline"
          disabled={busy}
          onClick={() =>
            ask({
              title: 'ปิดรับคำตอบถาวร?',
              description:
                'เมื่อปิดรับคำตอบแล้วจะไม่สามารถเปิดรับซ้ำได้อีก คำตอบที่ส่งเข้ามาแล้วจะยังคงได้รับการตรวจสอบและจ่ายรางวัลตามปกติ ส่วนงบประมาณของโควตาที่ยังไม่ได้ใช้จะคืนกลับเข้ายอดพร้อมใช้ของโครงการ',
              action: 'ยืนยันปิดรับคำตอบ',
              onConfirm: () => void runAction('close'),
            })
          }
        >
          ปิดรับคำตอบ
        </button>
      )}

      {feedback && (
        <div
          className={`cp-notice ${
            feedback.tone === 'success' ? 'cp-notice-success' : 'cp-notice-error'
          }`}
          role={feedback.tone === 'error' ? 'alert' : 'status'}
          style={{ flexBasis: '100%' }}
        >
          {feedback.text}
        </div>
      )}

      {dialog}
    </>
  );
}
