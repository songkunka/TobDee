import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isSupabaseConfigured, runtimePolicy } from '@/lib/env';
import { sanitizeNextPath } from '@/features/auth/schemas';
import { resolvePostAuthRoute } from '@/features/auth/service';
import { resolveCanonicalOrigin } from '@/lib/security/hardening';
import { evaluateBirthDateEligibility } from '@/modules/profiles/completion';

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const origin = resolveCanonicalOrigin(
    request.url,
    process.env.NEXT_PUBLIC_SITE_URL,
  );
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
      // A successful OAuth or confirmation callback is not evidence of consent.
      const alias = data.user.user_metadata?.display_name;
      const displayName = typeof alias === 'string' && alias.trim().length >= 2
        ? alias.trim() : 'ผู้ใช้งาน';

      const { data: existingUser } = await supabase
        .from('users')
        .select('id')
        .eq('id', data.user.id)
        .maybeSingle();

      if (!existingUser && runtimePolicy().accountWrites) {
        await supabase.from('users').insert({
          id: data.user.id,
          display_name: displayName.slice(0, 100),
        });
        const dob = evaluateBirthDateEligibility(data.user.user_metadata?.birth_date);
        if (dob.valid && dob.eligible && dob.birthYear) {
          await supabase.from('respondent_profiles').upsert(
            {
              user_id: data.user.id,
              birth_year: dob.birthYear,
              age_confirmed_18_plus: true,
            },
            { onConflict: 'user_id' },
          );
        }
      }

      const preferredNext =
        !existingUser && (!safeNext || safeNext === '/dashboard')
          ? '/onboarding?welcome=1'
          : safeNext;
      const destination = await resolvePostAuthRoute(data.user.id, preferredNext);
      return NextResponse.redirect(`${origin}${destination}`);
    }
  }

  const oauthError = searchParams.get('error');
  const oauthErrorDescription = searchParams.get('error_description') ?? '';
  if (oauthError) {
    const descLower = oauthErrorDescription.toLowerCase();
    if (descLower.includes('email')) {
      retry.searchParams.set('reason', 'provider_email_missing');
    } else if (oauthError === 'access_denied') {
      retry.searchParams.set('reason', 'oauth_cancelled');
    } else {
      retry.searchParams.set('reason', 'callback_failed');
    }
    return NextResponse.redirect(retry);
  }

  retry.searchParams.set('reason', 'callback_failed');
  return NextResponse.redirect(retry);
}
