import { createMiddlewareClient } from '@supabase/auth-helpers-nextjs';
import { NextResponse } from 'next/server';
import type { NextFetchEvent, NextRequest } from 'next/server';
import { logAudit } from '@/lib/audit';

export async function middleware(req: NextRequest, event: NextFetchEvent) {
  // The session check may refresh the login cookies, so it runs against a scratch response first.
  const scratch = NextResponse.next();
  const supabase = createMiddlewareClient({ req, res: scratch });
  const { data: { session } } = await supabase.auth.getSession();

  // `x-actor-id` tells server routes who is signed in, so their database changes are recorded under that person.
  // It is rebuilt here on every request, so a value sent by a caller never gets through.
  const requestHeaders = new Headers(req.headers);
  requestHeaders.delete('x-actor-id');
  if (session) requestHeaders.set('x-actor-id', session.user.id);
  const res = NextResponse.next({ request: { headers: requestHeaders } });
  scratch.cookies.getAll().forEach(c => res.cookies.set(c));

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
