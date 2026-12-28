import type { Metadata } from 'next';
import Link from 'next/link';
import { BrandLogo } from '@/components/brand/BrandLogo';
import { PolicyLinks } from '@/components/layout/PolicyLinks';
import { ResetPasswordForm } from '@/components/auth/ResetPasswordForm';
import { getVerifiedViewer } from '@/features/auth/service';
import '@/components/profile-ui/workspace.css';

export const metadata: Metadata = { title: 'ตั้งรหัสผ่านใหม่' };
export const dynamic = 'force-dynamic';

export default async function ResetPasswordPage() {
  const viewer = await getVerifiedViewer();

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
          <ResetPasswordForm hasSession={Boolean(viewer)} />
        </section>
      </main>
      <footer className="pt-4 text-[var(--td-muted)]">
        <PolicyLinks />
      </footer>
    </div>
  );
}
