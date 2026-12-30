import { DeeDee } from '@/components/brand/DeeDee';
import { PolicyLinks } from '@/components/layout/PolicyLinks';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BrandLogo } from '@/components/brand/BrandLogo';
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
          <BrandLogo variant="stacked" />
          <span className="sr-only">กลับหน้าแรก</span>
        </Link>

        <section className="relative w-full rounded-[20px] border border-[var(--td-line)] bg-[var(--td-surface)] p-6 sm:p-8">
          {!params.reason && <DeeDee pose="peek" placement="auth" />}
          {params.reason === 'callback_failed' && (
            <p role="alert" className="mb-4 rounded-xl border border-[#f5c2c0] bg-[var(--status-error-bg)] px-3.5 py-2.5 text-sm text-[var(--status-error-text)]">
              ยืนยันการเข้าสู่ระบบไม่ได้ ลองเข้าสู่ระบบอีกครั้งในเบราว์เซอร์ที่ใช้สมัคร
            </p>
          )}
          {params.reason === 'provider_email_missing' && (
            <p role="alert" className="mb-4 rounded-xl border border-[#f5c2c0] bg-[var(--status-error-bg)] px-3.5 py-2.5 text-sm text-[var(--status-error-text)]">
              ไม่สามารถดึงอีเมลจากบัญชีโซเชียลนี้ได้ กรุณาตรวจสอบว่าบัญชี Facebook มีอีเมลที่ยืนยันแล้วและอนุญาตการเข้าถึงอีเมล หรือเข้าสู่ระบบด้วย Google / อีเมลแทน
            </p>
          )}
          {params.reason === 'oauth_cancelled' && (
            <p role="alert" className="mb-4 rounded-xl border border-[var(--td-line)] bg-[var(--td-tint)] px-3.5 py-2.5 text-sm text-[var(--td-ink)]">
              ยกเลิกการเชื่อมต่อบัญชีแล้ว คุณสามารถลองเข้าสู่ระบบอีกครั้งได้
            </p>
          )}
          {(nextPath === '/my-surveys/create' || nextPath === '/surveys') && (
            <p className="mb-4 rounded-xl border border-[var(--td-tint-line)] bg-[var(--td-tint)] px-3.5 py-2 text-center text-sm font-medium text-[var(--td-emerald-ink)]">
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
      <footer className="pt-4 text-[var(--td-muted)]"><PolicyLinks /></footer>
    </div>
  );
}
