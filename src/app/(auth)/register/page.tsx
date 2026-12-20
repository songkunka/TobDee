import { redirect } from 'next/navigation';
import { sanitizeNextPath } from '@/lib/routing';

export default async function RegisterRedirectPage({
  searchParams,
}: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  const query = new URLSearchParams({ mode: 'register' });
  if (next) query.set('next', sanitizeNextPath(next));
  redirect('/login?' + query);
}
