'use client';

import { useState } from 'react';
import { apiRequest } from '@/lib/api/client';

export function MockSession() {
  const [state, setState] = useState<'idle' | 'loading' | 'started' | 'error' | 'expired'>('idle');

  async function start() {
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
    <div className="space-y-2">
      <p className="td-muted">ทดลองสร้างเซสชันเท่านั้น ไม่มีการตรวจบัตรหรือบันทึกผลลงบัญชี</p>
      <button type="button" className="td-outline" onClick={start}
        disabled={state === 'loading' || state === 'started'}>
        {state === 'loading' ? 'กำลังเริ่ม…' : state === 'started' ? 'เริ่มการจำลองแล้ว' :
          state === 'error' ? 'ลองเริ่มใหม่ (Mock)' : 'ทดลองเริ่ม e-KYC (Mock)'}
      </button>
      <p role="status">
        {state === 'started' && 'จบการทดลองที่ขั้นเริ่มต้น สถานะตัวตนและสิทธิ์ของคุณไม่เปลี่ยนแปลง'}
        {state === 'error' && 'เริ่มการจำลองไม่ได้ ลองอีกครั้งภายหลัง ไม่ต้องส่งเอกสาร'}
        {state === 'expired' && 'เซสชันหมดอายุ โหลดหน้าใหม่เพื่อเข้าสู่ระบบอีกครั้ง'}
      </p>
    </div>
  );
}
