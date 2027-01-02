import { NextResponse, type NextRequest } from 'next/server';
import { getCloudflareContext } from '@opennextjs/cloudflare';
import {
  ADMIN_ACCOUNT_RESTRICTED_CODE,
  ADMIN_ACCOUNT_RESTRICTED_MESSAGE,
  isAdminAllowedPath,
  isFullUserForbiddenPath,
  isPublicIcsExportPath,
  isResidentAllowedPath,
} from '@/core/auth/permissions';
import {
  parseCookieHeader,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from '@/core/auth/session';

const ROBOTS_HEADER = 'noindex, nofollow, noarchive, nosnippet';

function withRobotsHeader(response: NextResponse): NextResponse {
  response.headers.set('X-Robots-Tag', ROBOTS_HEADER);
  return response;
}

function isPublicPath(pathname: string): boolean {
  if (
    pathname === '/login' ||
    pathname === '/api/auth/login' ||
    pathname === '/api/auth/logout' ||
    pathname === '/api/inara/telegram/webhook' ||
    pathname === '/robots.txt' ||
    pathname === '/manifest.webmanifest' ||
    pathname === '/favicon.ico' ||
    pathname === '/icon.svg' ||
    pathname === '/star-icon.svg' ||
    pathname === '/apple-touch-icon.png' ||
    pathname === '/icon-192.png' ||
    pathname === '/icon-512.png'
  ) {
    return true;
  }
  if (isPublicIcsExportPath(pathname)) {
    return true;
  }
  return pathname.startsWith('/_next/') || pathname.startsWith('/icons/');
}

async function resolveSessionSecret(): Promise<string | undefined> {
  try {
    const context = await getCloudflareContext({ async: true });
    const cfSecret = (context?.env as unknown as Record<string, unknown> | undefined)
      ?.AUTH_SESSION_SECRET;
    if (typeof cfSecret === 'string' && cfSecret.trim().length > 0) {
      return cfSecret.trim();
    }
  } catch {
    // Outside Cloudflare Workers context (e.g. local Node runtime).
  }

  const envSecret = process.env.AUTH_SESSION_SECRET;
  return typeof envSecret === 'string' && envSecret.trim().length > 0
    ? envSecret.trim()
    : undefined;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (isPublicPath(pathname)) {
    return withRobotsHeader(NextResponse.next());
  }

  const sessionSecret = await resolveSessionSecret();
  const token = parseCookieHeader(request.headers.get('cookie'), SESSION_COOKIE_NAME);
  const claims = await verifySessionToken(token, sessionSecret);

  if (!claims) {
    if (pathname.startsWith('/api/')) {
      return withRobotsHeader(
        NextResponse.json({ ok: false, error: 'Autenticação necessária.' }, { status: 401 })
      );
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = '/login';
    if (pathname !== '/') {
      loginUrl.searchParams.set('next', pathname);
    }
    return withRobotsHeader(NextResponse.redirect(loginUrl));
  }

  if (claims.role === 'restricted_resident' && !isResidentAllowedPath(pathname)) {
    if (pathname.startsWith('/api/')) {
      return withRobotsHeader(
        NextResponse.json({ ok: false, error: 'Acesso restrito ao morador.' }, { status: 403 })
      );
    }
    const moradorUrl = request.nextUrl.clone();
    moradorUrl.pathname = '/inara/morador';
    moradorUrl.search = '';
    return withRobotsHeader(NextResponse.redirect(moradorUrl));
  }

  if (claims.role === 'admin' && !isAdminAllowedPath(pathname)) {
    if (pathname.startsWith('/api/')) {
      return withRobotsHeader(
        NextResponse.json(
          {
            ok: false,
            error: ADMIN_ACCOUNT_RESTRICTED_MESSAGE,
            code: ADMIN_ACCOUNT_RESTRICTED_CODE,
          },
          { status: 403 }
        )
      );
    }
    const adminUrl = request.nextUrl.clone();
    adminUrl.pathname = '/ajustes/admin';
    adminUrl.search = '';
    return withRobotsHeader(NextResponse.redirect(adminUrl));
  }

  if (claims.role === 'full_user' && isFullUserForbiddenPath(pathname)) {
    if (pathname.startsWith('/api/')) {
      return withRobotsHeader(
        NextResponse.json(
          { ok: false, error: 'Acesso restrito ao administrador.' },
          { status: 403 }
        )
      );
    }
    const settingsUrl = request.nextUrl.clone();
    settingsUrl.pathname = '/ajustes';
    settingsUrl.search = '';
    return withRobotsHeader(NextResponse.redirect(settingsUrl));
  }

  return withRobotsHeader(NextResponse.next());
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
