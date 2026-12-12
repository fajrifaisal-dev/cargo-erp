import { createServerClient, type CookieOptions } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

interface CookieToSet {
  name: string;
  value: string;
  options: CookieOptions;
}

const PUBLIC_PATHS = ['/login', '/setup', '/track', '/resi'];

/* Membangun URL redirect eksternal yang aman di balik reverse proxy (Nginx) agar tidak pernah redirect ke localhost:3000. */
function buildRedirectUrl(
  request: NextRequest,
  pathname: string,
  searchParams?: Record<string, string | null>
): URL {
  const forwardedHost =
    request.headers.get('x-forwarded-host') || request.headers.get('host');
  const forwardedProto =
    request.headers.get('x-forwarded-proto') ||
    request.nextUrl.protocol.replace(':', '') ||
    'https';

  const url = forwardedHost
    ? new URL(pathname, `${forwardedProto}://${forwardedHost}`)
    : request.nextUrl.clone();
  if (!forwardedHost) {
    url.pathname = pathname;
  }
  if (searchParams) {
    for (const [k, v] of Object.entries(searchParams)) {
      if (v === null) url.searchParams.delete(k);
      else url.searchParams.set(k, v);
    }
  }
  return url;
}

export async function middleware(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: CookieToSet[]) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          );
          supabaseResponse = NextResponse.next({
            request,
          });
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          );
        },
      },
    }
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isPublicPath = PUBLIC_PATHS.some(
    (p) => pathname === p || pathname.startsWith(`${p}/`)
  );

  if (!user) {
    if (!isPublicPath) {
      return NextResponse.redirect(buildRedirectUrl(request, '/login'));
    }
    return supabaseResponse;
  }

  // User is signed in — enforce TOTP MFA when a verified factor exists
  const { data: aal } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
  const needsMfa = aal?.currentLevel === 'aal1' && aal?.nextLevel === 'aal2';

  if (needsMfa) {
    if (pathname !== '/login') {
      return NextResponse.redirect(
        buildRedirectUrl(request, '/login', { mfa: '1' })
      );
    }
    return supabaseResponse;
  }

  if (pathname === '/login') {
    return NextResponse.redirect(
      buildRedirectUrl(request, '/', { mfa: null })
    );
  }

  return supabaseResponse;
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
};
