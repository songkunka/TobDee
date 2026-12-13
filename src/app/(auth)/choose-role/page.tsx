import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { RoleOnboardingSelector } from '@/components/auth/RoleOnboardingSelector';
import { getAuthenticatedContext, hasAnyBackOfficeRole } from '@/features/auth/service';
import { logoutAction } from '@/features/auth/actions';

export const dynamic = 'force-dynamic';

export default async function ChooseRolePage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) {
    redirect('/login?next=/choose-role');
  }

  const isBackOffice = hasAnyBackOfficeRole(ctx.roles);

  return (
    <div className="min-h-screen bg-[#f7f7f7] text-[#111827]">
      {/* Thin Top Progress Accent */}
      <div className="h-[3px] w-full bg-[#e5e7eb]">
        <div className="h-full w-1/2 bg-[#f37321]" />
      </div>

      <header className="mx-auto flex max-w-[1100px] items-center justify-between px-4 py-5">
        <Link
          href="/"
          aria-label="กลับหน้าแรก"
          className="inline-flex h-10 items-center rounded-full border border-[#e5e7eb] bg-white px-4 text-xs font-semibold text-[#374151] transition hover:border-[#d1d5db]"
        >
          ← หน้าแรก
        </Link>

        <Link href="/" className="inline-flex items-center">
          <BrandLogo variant="lockup" className="h-[38px] w-auto object-contain" />
        </Link>

        <form action={logoutAction}>
          <button
            type="submit"
            className="inline-flex h-10 items-center rounded-full border border-[#e5e7eb] bg-white px-4 text-xs font-semibold text-[#374151] transition hover:border-[#d1d5db] hover:text-[#111827]"
          >
            ออกจากระบบ
          </button>
        </form>
      </header>

      <main className="mx-auto flex max-w-[680px] flex-col items-center px-5 pb-16 pt-10 text-center sm:pt-14">
        <div className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-full border border-[#e5e7eb] bg-white p-2 shadow-xs">
          <BrandLogo variant="mark" className="h-full w-full object-contain" />
        </div>

        <h1 className="text-3xl font-extrabold tracking-tight text-[#111827] sm:text-4xl">
          สวัสดีคุณ{' '}
          <span className="border-b-2 border-dashed border-[#f37321] pb-0.5">
            {ctx.displayName}
          </span>
        </h1>
        <p className="mt-3 text-sm text-[#6b7280]">
          บัญชีของคุณพร้อมใช้งานแล้ว · คุณสามารถสลับบทบาทได้ตลอดเวลา
        </p>

        <RoleOnboardingSelector existingRoles={ctx.roles} />

        {isBackOffice && (
          <div className="mt-8 w-full max-w-[560px] rounded-2xl border border-[#e5e7eb] bg-white px-5 py-4 text-left">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#bd4509]">
                  BACK OFFICE ACCESS
                </span>
                <p className="text-sm font-semibold text-[#111827]">
                  พื้นที่ผู้ดูแลระบบและตรวจสอบ (Admin / Reviewer)
                </p>
              </div>
              <Link href="/admin" className="btn-pill-outline min-h-[40px] px-4 py-1.5 text-xs">
                เข้าสู่ Back Office →
              </Link>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
