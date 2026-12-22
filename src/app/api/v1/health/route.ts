import { apiSuccess } from '@/lib/api/response';

export const dynamic = 'force-dynamic';

export function GET() {
  const response = apiSuccess({ status: 'ok', service: 'tobdee' }, 200);
  response.headers.set('Cache-Control', 'no-store');
  return response;
}
