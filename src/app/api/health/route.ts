import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export function GET() {
  return NextResponse.json(
    { ok: true, status: 'ok', service: 'tobdee' },
    { headers: { 'Cache-Control': 'no-store' } },
  );
}
