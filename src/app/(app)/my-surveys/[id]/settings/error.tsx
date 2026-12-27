'use client';

import React from 'react';
import { ErrorState } from '@/components/ui/StateBlocks';

export default function ProjectSettingsError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="โหลดหน้าตั้งค่าและงบประมาณไม่สำเร็จ"
      description="เกิดข้อผิดพลาดขณะดึงข้อมูลโครงการและงบประมาณ กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่อีกครั้ง"
      retryLabel="ลองโหลดใหม่"
      onRetry={reset}
      secondaryAction={{
        label: 'กลับไปแบบสอบถามของฉัน',
        href: '/my-surveys',
      }}
    />
  );
}
