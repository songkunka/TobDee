import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SellingLanding } from '@/components/selling-replica/SellingLanding';
import { getAuthenticatedContext, resolvePostAuthRoute } from '@/features/auth/service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { absolute: 'TobDee | แพลตฟอร์มแบบสอบถามออนไลน์' },
  description:
    'แพลตฟอร์มแบบสอบถามออนไลน์ที่เชื่อมผู้ตอบแบบสอบถามและผู้วิจัยอย่างโปร่งใส ปลอดภัย พร้อมรับค่าตอบแทนที่ชัดเจน',
};

export default async function LandingPage() {
  const ctx = await getAuthenticatedContext();
  if (ctx) {
    redirect(await resolvePostAuthRoute(ctx.userId));
  }

  return <SellingLanding />;
}
