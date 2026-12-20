import { AuthScreen } from '@/components/auth/AuthScreen';

export const metadata = { title: 'สมัครสมาชิก | ตอบดี (TobDee)' };
export const dynamic = 'force-dynamic';

export default function RegisterPage() {
  return <AuthScreen params={{ mode: 'register' }} />;
}
