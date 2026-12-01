import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

export async function middleware(request: NextRequest) {
  const isAppRoute = request.nextUrl.pathname.startsWith('/app');
  const isOwnerRoute = request.nextUrl.pathname.startsWith('/owner');
  const isManagerRoute = request.nextUrl.pathname.startsWith('/manager');
  const isProtectedRoute = isAppRoute || isOwnerRoute || isManagerRoute;
  const isRootRoute = request.nextUrl.pathname === '/';
  const isLoginRoute = request.nextUrl.pathname === '/login';

  // If visiting /login, redirect to /
  if (isLoginRoute) {
    return NextResponse.redirect(new URL('/', request.url));
  }

  // Fast cookie check
  const allCookies = request.cookies.getAll();
  const hasAuthCookie = allCookies.some(
    (c) => c.name.includes('auth-token') || c.name.startsWith('sb-')
  );

  // If trying to access protected route with no auth cookie at all, redirect to / immediately
  if (isProtectedRoute && !hasAuthCookie) {
    return NextResponse.redirect(new URL('/', request.url));
  }

  // Skip Supabase auth round-trip only for background router prefetches
  const isPrefetch =
    request.headers.has('x-next-router-prefetch') ||
    request.headers.get('purpose') === 'prefetch';

  if (isPrefetch && isProtectedRoute && hasAuthCookie) {
    return NextResponse.next();
  }

  // Full page loads, navigations & Login verification
  let response = NextResponse.next({ request });
  const rawUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL ||
    process.env.SUPABASE_URL ||
    'https://placeholder.supabase.co';
  const rawKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    'placeholder-anon-key';

  const supabaseUrl = rawUrl.trim().replace(/^['"]|['"]$/g, '');
  const supabaseKey = rawKey.trim().replace(/^['"]|['"]$/g, '');

  const client = createServerClient(supabaseUrl, supabaseKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (values) => {
        values.forEach(({ name, value }) => {
          request.cookies.set(name, value);
        });
        response = NextResponse.next({ request });
        values.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  const redirectWithCookies = (pathname: string) => {
    const redirectResponse = NextResponse.redirect(new URL(pathname, request.url));
    response.cookies.getAll().forEach((cookie) => {
      redirectResponse.cookies.set(cookie);
    });
    return redirectResponse;
  };

  const {
    data: { user },
  } = await client.auth.getUser();

  if (isProtectedRoute && !user) {
    return redirectWithCookies('/');
  }

  if (user) {
    const metaRole = user.app_metadata?.role || user.user_metadata?.role;
    let isSuperAdmin = metaRole === 'super_admin';
    let isManager = metaRole === 'manager';

    if (!isSuperAdmin && !isManager) {
      const { data: profile } = await client
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .maybeSingle();

      if (profile?.role === 'super_admin') {
        isSuperAdmin = true;
      } else if (profile?.role === 'manager') {
        isManager = true;
      }
    }

    const isAdmin = !isSuperAdmin && !isManager;

    if ((isRootRoute || isLoginRoute) && request.nextUrl.searchParams.get('setup') !== '1') {
      if (isSuperAdmin) {
        return redirectWithCookies('/owner');
      }
      if (isManager) {
        return redirectWithCookies('/manager');
      }
      return redirectWithCookies('/app');
    }

    if (isOwnerRoute && !isSuperAdmin) {
      return redirectWithCookies(isManager ? '/manager' : '/app');
    }

    if (isAppRoute && isManager) {
      return redirectWithCookies('/manager');
    }

    if (isManagerRoute && isAdmin) {
      return redirectWithCookies('/app');
    }
  }

  return response;
}

export const config = {
  matcher: ['/', '/app/:path*', '/owner/:path*', '/manager/:path*', '/login'],
};
