'use client';

import { useState } from 'react';
import { Icon } from '@/components/profile-ui/WorkspaceUI';
import { apiRequest } from '@/lib/api/client';
import type { IdentityVerificationReadiness } from '@/modules/identity/readiness';

export function IdentityVerificationCard({
  readiness,
  currentStatus,
}: {
  readiness: IdentityVerificationReadiness;
  currentStatus: string;
}) {
  const [state, setState] = useState<'idle' | 'loading' | 'error' | 'expired'>('idle');
  const [errorMessage, setErrorMessage] = useState('');

  async function handleStart() {
    if (!readiness.enabled || state === 'loading') return;
    setState('loading');
    setErrorMessage('');

    const result = await apiRequest<{
      mode: string;
      authorizationUrl?: string;
      isMock: boolean;
    }>('/api/v1/identity/sessions', {
      method: 'POST',
      timeoutMs: 15_000,
      body: JSON.stringify({
        callbackUrl: new URL('/kyc', window.location.origin).href,
      }),
    });

    if (!result.ok) {
      if (result.error.code === 'ERR_UNAUTHENTICATED') {
        setState('expired');
        setErrorMessage('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่อีกครั้ง');
      } else {
        setState('error');
        setErrorMessage(
          'ไม่สามารถเริ่มการยืนยันตัวตนได้ในขณะนี้ กรุณาตรวจสอบสถานะแล้วลองใหม่อีกครั้ง',
        );
      }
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

    setState('error');
    setErrorMessage('ไม่สามารถเชื่อมต่อปลายทางการยืนยันตัวตนได้ กรุณาลองใหม่ภายหลัง');
  }

  return (
    <div className="kyc-action">
      <button
        type="button"
        className="kyc-btn-primary"
        onClick={() => void handleStart()}
        disabled={!readiness.enabled || state === 'loading'}
        aria-busy={state === 'loading' || undefined}
      >
        <span>
          {state === 'loading'
            ? 'กำลังเชื่อมต่อระบบยืนยันตัวตน…'
            : currentStatus === 'verified'
              ? 'ยืนยันตัวตนเรียบร้อยแล้ว'
              : 'เริ่มยืนยันตัวตนด้วยบัตรประชาชน'}
        </span>
        <Icon name="arrow" size={17} />
      </button>

      {!readiness.enabled && (
        <div className="kyc-gate-notice" role="status">
          <strong>การยืนยันตัวตนด้วยบัตรประชาชนถูกปิดไว้ชั่วคราว</strong>
          <p>
            ระบบอยู่ระหว่างดำเนินการขอสิทธิ์เชื่อมต่อและตรวจสอบมาตรฐานความปลอดภัยของผู้ให้บริการยืนยันตัวตน
            เมื่อเปิดใช้งานจริง ระบบจะตรวจสอบเฉพาะเกณฑ์อายุ 18 ปีขึ้นไปและรหัสป้องกันการตอบซ้ำโดยไม่จัดเก็บเลขบัตรประชาชนหรือภาพบัตร
          </p>
        </div>
      )}

      {(state === 'error' || state === 'expired') && errorMessage && (
        <p role="alert" className="kyc-status-note kyc-status-err">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
