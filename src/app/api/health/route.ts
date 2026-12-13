import { NextResponse } from 'next/server';
import { getPublicAppEnv, isSupabaseConfigured } from '@/lib/env';
import { getProviderSummary } from '@/features/identity/adapter';

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: 'tobdee',
    appEnv: getPublicAppEnv(),
    supabaseConfigured: isSupabaseConfigured(),
    providers: getProviderSummary(),
    timestamp: new Date().toISOString(),
  });
}
