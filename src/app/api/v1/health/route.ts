import { apiSuccess } from '@/lib/api/response';
import { runtimePolicy } from '@/lib/env';

export const dynamic = 'force-dynamic';

export function GET() {
  const policy = runtimePolicy();
  const response = apiSuccess({ status: 'ok', service: 'tobdee', ...policy }, 200,
    policy.sandboxWrites ? { isMock: true, mode: 'sandbox' } : { isMock: false });
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
