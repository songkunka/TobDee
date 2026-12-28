'use client';

import { ErrorState } from '@/components/ui/StateBlocks';

export default function RootError({ reset }: { reset: () => void }) {
  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-lg">
        <ErrorState
          title="ไม่สามารถเปิดหน้านี้ได้ในขณะนี้"
          description="เกิดข้อผิดพลาดระหว่างโหลดข้อมูล กรุณาลองใหม่อีกครั้งหรือกลับไปหน้าแรก"
          onRetry={reset}
          secondaryAction={{ label: 'กลับหน้าแรก', href: '/' }}
        />
      </div>
    </main>
  );
}
