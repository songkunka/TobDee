import { AuthScreen } from '@/components/auth/AuthScreen';

export const metadata = { title: 'เข้าสู่ระบบ | ตอบดี (TobDee)' };
export const dynamic = 'force-dynamic';

export default async function LoginPage({ searchParams }: {
  searchParams: Promise<{ next?: string; reason?: string; mode?: string }>;
}) {
  return <AuthScreen params={await searchParams} />;
}
