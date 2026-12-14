import Link from 'next/link';
import { PublicNav } from '@/components/layout/PublicNav';
import { PublicFooter } from '@/components/layout/PublicFooter';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { getAuthenticatedContext, resolvePostAuthRoute } from '@/features/auth/service';

export const dynamic = 'force-dynamic';

export default async function TermsPage() {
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
            <StatusBadge tone="peach">เอกสารข้อกำหนด · เวอร์ชัน v1.0</StatusBadge>
            <h1 className="mt-3 text-2xl font-bold text-[var(--ci-ink)] sm:text-3xl">
              ข้อกำหนดการใช้งานแพลตฟอร์มตอบดี (Terms of Service)
            </h1>
            <p className="mt-1 text-xs text-[var(--ci-muted)]">
              มีผลบังคับใช้: เวอร์ชัน v1.0 · บันทึกการยอมรับแยกต่างหากจากประกาศความเป็นส่วนตัว
            </p>
          </div>

          <section className="space-y-2 text-sm text-[var(--ci-ink)]">
            <h2 className="text-lg font-bold">1. คุณสมบัติของผู้ใช้งาน</h2>
            <p className="text-[var(--ci-muted)]">
              ผู้ใช้งานต้องมีอายุ 18 ปีบริบูรณ์ขึ้นไป และต้องให้ข้อมูลบัญชีที่เป็นความจริง
              ห้ามสร้างหลายบัญชีเพื่อบิดเบือนผลการวิจัยหรือรับสิทธิ์ซ้ำซ้อน
            </p>
          </section>

          <section className="space-y-2 text-sm text-[var(--ci-ink)]">
            <h2 className="text-lg font-bold">2. ความรับผิดชอบของผู้วิจัยและผู้ตอบ</h2>
            <p className="text-[var(--ci-muted)]">
              ผู้วิจัยต้องไม่เก็บข้อมูลส่วนบุคคลที่ระบุตัวตนโดยไม่จำเป็น และต้องผ่านเกณฑ์จริยธรรมที่กำหนดก่อนเผยแพร่
              ส่วนผู้ตอบต้องตอบคำถามด้วยความสุจริตตามประสบการณ์จริง
            </p>
          </section>

          <section className="space-y-2 text-sm text-[var(--ci-ink)]">
            <h2 className="text-lg font-bold">3. การยืนยันตัวตนและค่าตอบแทน</h2>
            <p className="text-[var(--ci-muted)]">
              การรับงานที่มีค่าตอบแทนเป็นเงินจริงและการถอนเงินจะเปิดใช้งานเมื่อระบบเชื่อมต่อผู้ให้บริการยืนยันตัวตนและชำระเงินที่ได้รับอนุญาตตามกฎหมายแล้วเท่านั้น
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
            <Link href="/privacy" className="btn-outline">
              อ่านประกาศความเป็นส่วนตัว
            </Link>
          </div>
        </article>
      </main>

      {!appHome && <PublicFooter />}
    </div>
  );
}
