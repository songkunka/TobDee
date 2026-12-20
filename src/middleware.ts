import { sanitizeNextPath } from '@/lib/routing';
import { NextResponse, type NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/middleware';

const PROTECTED_PREFIXES = [
  '/dashboard',
  '/surveys',
  '/wallet',
  '/history',
  '/my-surveys',
  '/kyc',
  '/privacy-settings',
  '/onboarding',
  '/profile',
  '/respondent',
  '/researcher',
  '/admin',
];
const AUTH_GUEST_PREFIXES = ['/login', '/register'];
const ADMIN_ROLES = ['admin', 'reviewer', 'finance_operator', 'ethics_reviewer'];

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isLanding = pathname === '/';
  const isProtected = PROTECTED_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix),
  );
  const isAuthGuestPage = AUTH_GUEST_PREFIXES.some((prefix) =>
    pathname.startsWith(prefix),
  );

  if (!isLanding && !isProtected && !isAuthGuestPage) {
    return NextResponse.next();
  }

  const { response, user, supabase, configured } = await updateSession(request);

  if (pathname.startsWith('/choose-role')) {
    const target = user ? '/dashboard' : '/login';
    return NextResponse.redirect(new URL(target, request.url));
  }

  // Logged-in users must never return to Landing (/), /login, or /register.
  if ((isLanding || isAuthGuestPage) && configured && user) {
    const nextParam = request.nextUrl.searchParams.get('next');
    const safeTarget = sanitizeNextPath(nextParam);
    const redirectResponse = NextResponse.redirect(new URL(safeTarget, request.url));
    redirectResponse.headers.set('Cache-Control', 'no-store, must-revalidate');
    return redirectResponse;
  }

  if (isProtected && (!configured || !user)) {
    const loginUrl = new URL('/login', request.url);
    loginUrl.searchParams.set('next', sanitizeNextPath(['/onboarding', '/profile', '/privacy-settings', '/kyc'].includes(pathname) ? pathname + request.nextUrl.search : pathname));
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
      return NextResponse.redirect(new URL('/dashboard', request.url));
    }
  }

  if (isLanding || isAuthGuestPage) {
    response.headers.set('Cache-Control', 'no-store, must-revalidate');
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.png|brand/|selling/|samples/).*)'],
};
