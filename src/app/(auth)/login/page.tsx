import Link from 'next/link';
import { redirect } from 'next/navigation';
import { TobDeeWordmark } from '@/components/selling-replica/components/Icons';
import '@/components/profile-ui/workspace.css';
import { LoginForm } from '@/components/auth/LoginForm';
import { sanitizeNextPath } from '@/features/auth/schemas';
import { getAuthenticatedContext, resolvePostAuthRoute } from '@/features/auth/service';

export const metadata = { title: 'เข้าสู่ระบบหรือสมัครสมาชิก | ตอบดี (TobDee)' };
export const dynamic = 'force-dynamic';

interface LoginPageProps {
  searchParams: Promise<{ next?: string; reason?: string; mode?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextPath = sanitizeNextPath(params.next);
  const initialMode = params.mode === 'register' ? 'register' : 'login';

  const ctx = await getAuthenticatedContext();
  if (ctx) {
    const destination = await resolvePostAuthRoute(ctx.userId, params.next);
    redirect(destination);
  }

  return (
    <div className="td-work td-login flex flex-col items-center px-4 py-8">
      <header className="flex w-full justify-center pt-1">
        <Link href="/" aria-label="หน้าแรก ตอบดี TobDee" className="inline-flex items-center">
          <TobDeeWordmark />
        </Link>
      </header>

      <main className="my-auto w-full max-w-[440px] py-8">
        <section className="w-full td-panel">
          {params.reason === 'callback_failed' && (
            <p role="alert" className="mb-4">ยืนยันการเข้าสู่ระบบไม่ได้ ลองเข้าสู่ระบบอีกครั้งในเบราว์เซอร์ที่ใช้สมัคร</p>
          )}
          {(nextPath === '/my-surveys/create' || nextPath === '/surveys') && (
            <p className="td-muted mb-4 text-center">
              {nextPath === '/surveys' ? 'เข้าสู่ระบบเพื่อดูรายการแบบสอบถาม' : 'เข้าสู่ระบบเพื่อสร้างโครงการเก็บข้อมูล'}
            </p>
          )}
          <LoginForm
            nextPath={nextPath}
            configReason={params.reason}
            initialMode={initialMode}
          />
        </section>
      </main>
    </div>
  );
}
