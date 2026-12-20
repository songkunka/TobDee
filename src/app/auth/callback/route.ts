import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isSupabaseConfigured, runtimePolicy } from '@/lib/env';
import { sanitizeNextPath } from '@/features/auth/schemas';
import { resolvePostAuthRoute } from '@/features/auth/service';

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get('code');
  const nextParam = searchParams.get('next');
  const safeNext = nextParam ? sanitizeNextPath(nextParam) : undefined;

  const retry = new URL('/login', origin);
  if (safeNext) retry.searchParams.set('next', safeNext);

  if (!isSupabaseConfigured()) {
    retry.searchParams.set('reason', 'supabase_not_configured');
    return NextResponse.redirect(retry);
  }

  if (code) {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error && data.user) {
      const displayName =
        typeof data.user.user_metadata?.full_name === 'string' &&
        data.user.user_metadata.full_name.trim().length >= 2
          ? data.user.user_metadata.full_name.trim()
          : typeof data.user.user_metadata?.display_name === 'string' &&
              data.user.user_metadata.display_name.trim().length >= 2
            ? data.user.user_metadata.display_name.trim()
            : (data.user.email?.split('@')[0] ?? 'ผู้ใช้งาน');

      const { data: existingUser } = await supabase
        .from('users')
        .select('id')
        .eq('id', data.user.id)
        .maybeSingle();

      if (!existingUser && runtimePolicy().accountWrites) {
        const now = new Date().toISOString();
        await supabase.from('users').insert({
          id: data.user.id,
          display_name: displayName.slice(0, 100),
          accepted_terms_version: 'v1.0',
          accepted_terms_at: now,
          acknowledged_privacy_version: 'v1.0',
          acknowledged_privacy_at: now,
        });
      }

      const destination = await resolvePostAuthRoute(data.user.id, safeNext);
      return NextResponse.redirect(`${origin}${destination}`);
    }
  }

  retry.searchParams.set('reason', 'callback_failed');
  return NextResponse.redirect(retry);
}
