import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SellingLanding } from '@/components/selling-replica/SellingLanding';
import { getAuthenticatedContext, resolvePostAuthRoute } from '@/features/auth/service';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'ตอบดี (TobDee) | ตอบแบบสอบถามและเก็บข้อมูล',
  description:
    'ตอบดีเชื่อมคนที่อยากตอบแบบสอบถามกับคนที่อยากเก็บข้อมูล ดูวิธีเริ่มต้น เงื่อนไขรางวัล และสถานะการยืนยันตัวตนในช่วงทดสอบ',
};

export default async function LandingPage() {
  const ctx = await getAuthenticatedContext();
  if (ctx) {
    redirect(await resolvePostAuthRoute(ctx.userId));
  }

  return <SellingLanding />;
}
