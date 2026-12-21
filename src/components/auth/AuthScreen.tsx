import { PolicyLinks } from '@/components/layout/PolicyLinks';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { TobDeeMark } from '@/components/selling-replica/components/Icons';
import '@/components/profile-ui/workspace.css';
import { LoginForm } from '@/components/auth/LoginForm';
import { sanitizeNextPath } from '@/features/auth/schemas';
import { getAuthenticatedContext, resolvePostAuthRoute } from '@/features/auth/service';

export async function AuthScreen({ params }: {
  params: { next?: string; reason?: string; mode?: string };
}) {
  const nextPath = sanitizeNextPath(params.next);
  const initialMode = params.mode === 'register' ? 'register' : 'login';

  const ctx = await getAuthenticatedContext();
  if (ctx) {
    const destination = await resolvePostAuthRoute(ctx.userId, params.next);
    redirect(destination);
  }

  return (
    <div className="td-work td-login flex min-h-screen flex-col items-center px-4 py-8">
      <main className="my-auto flex w-full max-w-[432px] flex-col items-center py-6">
        <Link
          href="/"
          className="mb-6 inline-flex items-center gap-3 no-underline transition hover:opacity-90"
          style={{ textDecoration: 'none' }}
        >
          <TobDeeMark size={42} />
          <span className="flex flex-col leading-none">
            <span className="text-[23px] font-bold tracking-tight text-[#1d2b26]">TobDee</span>
            <span className="mt-0.5 text-[12px] font-semibold tracking-wide text-[#147a63]">ตอบดี</span>
          </span>
          <span className="sr-only">กลับหน้าแรก</span>
        </Link>

        <section className="w-full rounded-[24px] border border-[#d4e3dc] bg-white p-7 sm:p-8">
          {params.reason === 'callback_failed' && (
            <p role="alert" className="mb-4 rounded-xl border border-[#f5c2c0] bg-[#fef2f2] px-3.5 py-2.5 text-sm text-[#991b1b]">
              ยืนยันการเข้าสู่ระบบไม่ได้ ลองเข้าสู่ระบบอีกครั้งในเบราว์เซอร์ที่ใช้สมัคร
            </p>
          )}
          {(nextPath === '/my-surveys/create' || nextPath === '/surveys') && (
            <p className="mb-4 rounded-xl bg-[#f3f9f6] px-3.5 py-2 text-center text-sm font-medium text-[#106551]">
              {nextPath === '/surveys' ? 'เข้าสู่ระบบเพื่อดูรายการแบบสอบถาม' : 'เข้าสู่ระบบเพื่อสร้างโครงการเก็บข้อมูล'}
            </p>
          )}
          <LoginForm
            key={initialMode}
            nextPath={nextPath}
            configReason={params.reason}
            initialMode={initialMode}
          />
        </section>
      </main>
      <footer className="pt-4 text-[#4b6359]"><PolicyLinks /></footer>
    </div>
  );
}
