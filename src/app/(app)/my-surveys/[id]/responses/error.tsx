'use client';

import React from 'react';
import { ErrorState } from '@/components/ui/StateBlocks';

export default function ProjectResponsesError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorState
      title="โหลดหน้าคำตอบไม่สำเร็จ"
      description="เกิดข้อผิดพลาดขณะดึงรายการคำตอบของแบบสอบถามนี้ กรุณาตรวจสอบการเชื่อมต่อแล้วลองใหม่อีกครั้ง"
      retryLabel="ลองโหลดใหม่"
      onRetry={reset}
      secondaryAction={{
        label: 'กลับไปแบบสอบถามของฉัน',
        href: '/my-surveys',
      }}
    />
  );
}
