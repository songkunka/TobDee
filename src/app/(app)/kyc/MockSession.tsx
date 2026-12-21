'use client';

import { useRef, useState } from 'react';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import { apiRequest } from '@/lib/api/client';

export function MockSession({
  canStartSession = true,
}: {
  canStartSession?: boolean;
}) {
  const [state, setState] = useState<'idle' | 'loading' | 'started' | 'error' | 'expired'>('idle');
  const dialogRef = useRef<HTMLDialogElement>(null);

  async function handleStart() {
    if (!canStartSession) {
      const dialog = dialogRef.current;
      if (dialog && !dialog.open) {
        dialog.showModal();
        dialog.querySelector('h2')?.focus();
      }
      return;
    }

    setState('loading');
    const result = await apiRequest<{
      sessionId: string; isMock: boolean; isAgeVerifiedByKyc: boolean;
    }>('/api/v1/identity/sessions', {
      method: 'POST',
      body: JSON.stringify({ callbackUrl: new URL('/kyc', window.location.origin).href }),
    });
    if (!result.ok) {
      setState(result.error?.code === 'ERR_UNAUTHENTICATED' ? 'expired' : 'error');
      return;
    }
    // Never follow a provider redirect or treat the mock session as proof of identity.
    setState(result.meta?.isMock === true && result.data?.isMock === true &&
      result.data.isAgeVerifiedByKyc === false && typeof result.data.sessionId === 'string' &&
      result.data.sessionId.startsWith('mock-idv-') ? 'started' : 'error');
  }

  return (
    <div className="kyc-action">
      <button
        type="button"
        className="kyc-btn-primary"
        onClick={handleStart}
        disabled={state === 'loading' || state === 'started'}
      >
        <span>
          {state === 'loading'
            ? 'กำลังเชื่อมต่อระบบยืนยันตัวตน…'
            : state === 'started'
              ? 'ส่งคำขอยืนยันตัวตนแล้ว'
              : state === 'error'
                ? 'ลองเริ่มยืนยันตัวตนอีกครั้ง'
                : 'เริ่มยืนยันตัวตนด้วยบัตรประชาชน'}
        </span>
        <Icon name="arrow" size={17} />
      </button>

      {state !== 'idle' && (
        <p
          role="status"
          className={
            state === 'started'
              ? 'kyc-status-note kyc-status-ok'
              : state === 'error' || state === 'expired'
                ? 'kyc-status-note kyc-status-err'
                : 'kyc-status-note'
          }
        >
          {state === 'started' && 'สร้างคำขอยืนยันตัวตนเรียบร้อยแล้ว กรุณารอการตรวจสอบสถานะ'}
          {state === 'error' && 'ไม่สามารถเริ่มการยืนยันตัวตนได้ในขณะนี้ กรุณาลองอีกครั้งภายหลัง'}
          {state === 'expired' && 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง'}
        </p>
      )}

      <dialog ref={dialogRef} className="kyc-dialog" aria-labelledby="kyc-dialog-title">
        <div className="kyc-dialog-head">
          <h2 id="kyc-dialog-title" tabIndex={-1}>ยืนยันตัวตนด้วยบัตรประชาชน (e-KYC)</h2>
          <button
            type="button"
            className="kyc-close"
            aria-label="ปิด"
            onClick={() => dialogRef.current?.close()}
          >
            ×
          </button>
        </div>
        <p className="text-sm text-[var(--tb-text-secondary)]">
          ขั้นตอนการยืนยันตัวตนผ่านผู้ให้บริการ e-KYC เพื่อป้องกันการตอบซ้ำและตรวจสอบว่าอายุตรงกับข้อมูลที่ลงทะเบียนไว้
        </p>
        <ol className="kyc-dialog-steps">
          <li>
            <span>1</span>
            <div><strong>เตรียมบัตรประชาชนตัวจริง</strong> สำหรับตรวจสอบยืนยันผ่านแอปผู้ให้บริการ</div>
          </li>
          <li>
            <span>2</span>
            <div><strong>ตรวจความตรงกันของอายุ</strong> ต้องอายุ 18 ปีขึ้นไปและตรงกับข้อมูลบัญชี</div>
          </li>
          <li>
            <span>3</span>
            <div><strong>เริ่มตอบแบบสอบถามได้ทันที</strong> เมื่อทำครบทั้งการตั้งค่าข้อมูลจับคู่แบบสอบถามและยืนยันตัวตน</div>
          </li>
        </ol>
        <button
          type="button"
          className="kyc-btn-primary"
          onClick={() => dialogRef.current?.close()}
        >
          เข้าใจแล้ว
        </button>
      </dialog>
    </div>
  );
}
