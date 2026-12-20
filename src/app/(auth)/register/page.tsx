import { AuthScreen } from '@/components/auth/AuthScreen';

export const metadata = { title: 'สมัครสมาชิก | ตอบดี (TobDee)' };
export const dynamic = 'force-dynamic';

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return <AuthScreen params={{ mode: 'register', next }} />;
}
