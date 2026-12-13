import { NextResponse, type NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';

const PROTECTED_PREFIXES = ['/choose-role', '/respondent', '/researcher', '/admin'];
const ADMIN_ROLES = ['admin', 'reviewer', 'finance_operator'];

export async function middleware(request: NextRequest) {
  const { response, user, supabase, configured } = await updateSession(request);
  const pathname = request.nextUrl.pathname;
  const isProtected = PROTECTED_PREFIXES.some((prefix) => pathname.startsWith(prefix));

  if (isProtected && (!configured || !user)) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', pathname);
    if (!configured) {
      loginUrl.searchParams.set('reason', 'supabase_not_configured');
    }
    return NextResponse.redirect(loginUrl);
  }

  if (pathname.startsWith('/admin') && user && supabase) {
    const { data: roles } = await supabase
      .from('user_roles')
      .select('role')
      .eq('user_id', user.id);

    const allowed = roles?.some((r) => ADMIN_ROLES.includes(r.role));
    if (!allowed) {
      return NextResponse.redirect(new URL('/choose-role', request.url));
    }
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|brand/).*)'],
};
