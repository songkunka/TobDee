import Link from 'next/link';
import { redirect } from 'next/navigation';
import { FastworkLogo } from '@/components/fastwork/FastworkLogo';
import { LoginForm } from '@/components/auth/LoginForm';
import { sanitizeNextPath } from '@/features/auth/schemas';
import { getAuthenticatedContext, resolvePostAuthRoute } from '@/features/auth/service';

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
    <div className="flex min-h-screen flex-col items-center bg-[#f4f4f4] px-4 py-6 text-[#111315]">
      <header className="flex w-full justify-center pt-1">
        <Link href="/" aria-label="หน้าแรก fastwork" className="inline-flex items-center">
          <FastworkLogo />
        </Link>
      </header>

      <main className="my-auto w-full max-w-[380px] pb-10">
        <section className="w-full rounded-[24px] bg-white px-7 py-8 shadow-[0_8px_32px_rgba(0,0,0,0.06)]">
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
