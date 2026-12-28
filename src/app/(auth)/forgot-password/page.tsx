import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { PolicyLinks } from '@/components/layout/PolicyLinks';
import { ForgotPasswordForm } from '@/components/auth/ForgotPasswordForm';
import { getAuthenticatedContext } from '@/features/auth/service';
import '@/components/profile-ui/workspace.css';

export const metadata: Metadata = { title: 'ลืมรหัสผ่าน' };
export const dynamic = 'force-dynamic';

export default async function ForgotPasswordPage() {
  const ctx = await getAuthenticatedContext();
  if (ctx) {
    redirect('/dashboard');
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

        <section className="w-full rounded-[24px] border border-[var(--td-line)] bg-white p-7 sm:p-8">
          <ForgotPasswordForm />
        </section>
      </main>
      <footer className="pt-4 text-[var(--td-muted)]">
        <PolicyLinks />
      </footer>
    </div>
  );
}
