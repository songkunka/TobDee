import { redirect } from 'next/navigation';
import { SellingLanding } from '@/components/selling-replica/SellingLanding';
import { getAuthenticatedContext, resolvePostAuthRoute } from '@/features/auth/service';

export const dynamic = 'force-dynamic';

export default async function LandingPage() {
  const ctx = await getAuthenticatedContext();
  if (ctx) {
    redirect(await resolvePostAuthRoute(ctx.userId));
  }

  return <SellingLanding />;
}
