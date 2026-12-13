import { NextResponse } from 'next/server';
import { createSupabaseServerClient } from '@/lib/supabase/server';
import { isSupabaseConfigured } from '@/lib/env';

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json(
      { error: 'Supabase configuration is not set.' },
      { status: 503 }
    );
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const [{ data: profile }, { data: roles }, { data: identity }] = await Promise.all([
    supabase
      .from('users')
      .select('id, display_name, status, is_demo_account, created_at')
      .eq('id', user.id)
      .maybeSingle(),
    supabase.from('user_roles').select('role, granted_at').eq('user_id', user.id),
    supabase
      .from('identity_verifications')
      .select('provider, environment, status, verified_at, expires_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  return NextResponse.json({
    user: profile ?? { id: user.id, display_name: user.user_metadata?.display_name ?? null },
    roles: roles ?? [],
    identity: identity ?? { status: 'unverified', provider: 'not_configured' },
  });
}
