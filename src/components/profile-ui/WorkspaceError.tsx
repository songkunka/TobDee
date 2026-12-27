'use client';

import { ErrorState } from '@/components/ui/StateBlocks';

export default function WorkspaceError({ reset }: { reset: () => void }) {
  return (
    <ErrorState
      title="เปิดหน้านี้ไม่ได้ในขณะนี้"
      description="เกิดข้อผิดพลาดระหว่างโหลดข้อมูล กรุณาลองใหม่อีกครั้งหรือกลับไปหน้าแรก"
      onRetry={reset}
      secondaryAction={{ label: 'กลับไปหน้าแรก', href: '/dashboard' }}
    />
  );
}
