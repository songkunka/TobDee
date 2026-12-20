import { NextResponse } from 'next/server';
import { runtimePolicy } from '@/lib/env';

export const dynamic = 'force-dynamic';

export function GET() {
  return NextResponse.json({ ok: true, service: 'tobdee', ...runtimePolicy(), timestamp: new Date().toISOString() },
    { headers: { 'Cache-Control': 'no-store' } });
}
