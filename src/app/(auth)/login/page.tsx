import Link from 'next/link';
import { redirect } from 'next/navigation';
import { TobDeeWordmark } from '@/components/selling-replica/components/Icons';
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
    <div
      className="flex min-h-screen flex-col items-center px-4 py-6 text-[#1d2b26]"
      style={{
        fontFamily:
          'var(--font-noto-sans-thai), "Google Sans", "Noto Sans Thai", system-ui, -apple-system, sans-serif',
        background:
          'radial-gradient(circle at 50% 35%, #ffffff 0%, #fafcfb 52%, #e6efeb 100%)',
      }}
    >
      <header className="flex w-full justify-center pt-2">
        <Link href="/" aria-label="หน้าแรก TobDee" className="inline-flex items-center">
          <TobDeeWordmark />
        </Link>
      </header>

      <main className="my-auto w-full max-w-[400px] py-8 pb-10">
        <section className="w-full rounded-[24px] border border-[#d4e3dc] bg-white px-7 py-8 shadow-[0_14px_36px_rgba(29,43,38,0.08)]">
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
