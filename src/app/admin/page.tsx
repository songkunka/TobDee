import { redirect } from 'next/navigation';
import { getAuthenticatedContext, hasAnyBackOfficeRole } from '@/features/auth/service';
import { AdminConsoleClient } from '@/components/admin/AdminConsoleClient';

export const dynamic = 'force-dynamic';

export default async function AdminDashboardPage() {
  const ctx = await getAuthenticatedContext();
  if (!ctx) redirect('/login?next=/admin');
  if (!hasAnyBackOfficeRole(ctx.roles)) redirect('/choose-role');

  return <AdminConsoleClient initialRoles={ctx.roles} />;
}
