import { createMiddlewareClient } from '@supabase/auth-helpers-nextjs';
import { NextResponse } from 'next/server';
import type { NextFetchEvent, NextRequest } from 'next/server';
import { logAudit } from '@/lib/audit';

export async function middleware(req: NextRequest, event: NextFetchEvent) {
  const res = NextResponse.next();
  const supabase = createMiddlewareClient({ req, res });
  const { data: { session } } = await supabase.auth.getSession();

  const isAuthPage = req.nextUrl.pathname.startsWith('/login') || req.nextUrl.pathname.startsWith('/auth');

  if (!session && !isAuthPage) {
    return NextResponse.redirect(new URL('/login', req.url));
  }
  // Audit trail: record who called any state-changing API route (never the request body).
  const method = req.method.toUpperCase();
  if (session && req.nextUrl.pathname.startsWith('/api/') && method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    event.waitUntil(logAudit({
      action: 'api_request',
      actorId: session.user.id,
      entity: req.nextUrl.pathname,
      detail: { method },
      ip: req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
    }));
  }
  if (session && req.nextUrl.pathname === '/login') {
    return NextResponse.redirect(new URL('/dashboard', req.url));
  }
  return res;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|.*\\.png$).*)'],
};
