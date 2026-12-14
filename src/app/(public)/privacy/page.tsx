import Link from 'next/link';
import { PublicNav } from '@/components/layout/PublicNav';
import { PublicFooter } from '@/components/layout/PublicFooter';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { getAuthenticatedContext, resolvePostAuthRoute } from '@/features/auth/service';

export const dynamic = 'force-dynamic';

export default async function PrivacyPage() {
  const ctx = await getAuthenticatedContext();
  const appHome = ctx ? await resolvePostAuthRoute(ctx.userId) : null;

  return (
    <div className="min-h-screen bg-[var(--ci-cream)]">
      <PublicNav
        mode="auth"
        logoHref={appHome ?? '/'}
        secondaryHref={appHome ?? '/'}
        secondaryLabel={appHome ? 'กลับเข้าสู่แอป' : 'กลับหน้าแรก'}
      />

      <main className="mx-auto max-w-[820px] px-5 py-10">
        <article className="ci-card space-y-6 p-6 sm:p-10">
          <div>
            <StatusBadge tone="blue">PDPA Notice · เวอร์ชัน v1.0</StatusBadge>
            <h1 className="mt-3 text-2xl font-bold text-[var(--ci-ink)] sm:text-3xl">
              ประกาศความเป็นส่วนตัว (Privacy Notice)
            </h1>
            <p className="mt-1 text-xs text-[var(--ci-muted)]">
              อธิบายการเก็บรวบรวม ใช้ และคุ้มครองข้อมูลส่วนบุคคลตามหลัก PDPA
            </p>
          </div>

          <section className="space-y-2 text-sm text-[var(--ci-ink)]">
            <h2 className="text-lg font-bold">1. ข้อมูลที่เราจัดเก็บเท่าที่จำเป็น (Data Minimization)</h2>
            <p className="text-[var(--ci-muted)]">
              ระบบจัดเก็บข้อมูลบัญชี (อีเมล ชื่อที่แสดง ประวัติการยอมรับข้อกำหนด)
              และข้อมูลโปรไฟล์เชิงประชากรศาสตร์ (ช่วงอายุ จังหวัด อาชีพ) เพื่อใช้จับคู่แบบสอบถามเท่านั้น
            </p>
          </section>

          <section className="space-y-2 text-sm text-[var(--ci-ink)]">
            <h2 className="text-lg font-bold">2. ไม่จัดเก็บเลขบัตรประชาชนหรือภาพบัตรดิบ</h2>
            <p className="text-[var(--ci-muted)]">
              เมื่อเชื่อมต่อระบบยืนยันตัวตนในอนาคต ระบบจะบันทึกเฉพาะสถานะการยืนยันและเลขอ้างอิงจากผู้ให้บริการ (เช่น ThaID)
              โดยไม่เก็บเลขบัตรประชาชนหรือภาพถ่ายบัตรดิบไว้ในฐานข้อมูลหลัก
            </p>
          </section>

          <section className="space-y-2 text-sm text-[var(--ci-ink)]">
            <h2 className="text-lg font-bold">3. การแยกสิทธิ์และการเข้าถึงข้อมูล</h2>
            <p className="text-[var(--ci-muted)]">
              ข้อมูลทุกตารางถูกควบคุมด้วย Row Level Security (RLS) ผู้ใช้สามารถเข้าถึงและแก้ไขได้เฉพาะข้อมูลของตนเอง
              และผู้วิจัยจะไม่สามารถดูข้อมูลระบุตัวตนของผู้ตอบได้
            </p>
          </section>

          <div className="flex flex-wrap gap-3 border-t border-[var(--ci-line)] pt-5">
            {appHome ? (
              <Link href={appHome} className="btn-primary">
                กลับเข้าสู่แอป
              </Link>
            ) : (
              <Link href="/login" className="btn-primary">
                ไปหน้าเข้าสู่ระบบ / สมัครสมาชิก
              </Link>
            )}
            <Link href="/terms" className="btn-outline">
              อ่านข้อกำหนดการใช้งาน
            </Link>
          </div>
        </article>
      </main>

      {!appHome && <PublicFooter />}
    </div>
  );
}
