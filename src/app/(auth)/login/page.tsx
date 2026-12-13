import Link from 'next/link';
import { FastworkLogo } from '@/components/fastwork/FastworkLogo';
import { LoginForm } from '@/components/auth/LoginForm';
import { sanitizeNextPath } from '@/features/auth/schemas';

interface LoginPageProps {
  searchParams: Promise<{ next?: string; reason?: string; mode?: string }>;
}

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const params = await searchParams;
  const nextPath = sanitizeNextPath(params.next);
  const initialMode = params.mode === 'register' ? 'register' : 'login';

  return (
    <div className="flex min-h-screen flex-col items-center bg-[#f4f4f4] px-4 py-6 text-[#111315]">
      <header className="mb-20 flex w-full justify-center pt-1">
        <Link href="/" aria-label="หน้าแรก fastwork" className="inline-flex items-center">
          <FastworkLogo />
        </Link>
      </header>

      <main className="w-full max-w-[380px]">
        <section className="w-full rounded-[22px] bg-white px-7 py-8 shadow-[0_6px_30px_rgba(0,0,0,0.06)]">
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
