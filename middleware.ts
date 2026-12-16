import type {SupabaseClient} from '@supabase/supabase-js';
import { NextResponse, type NextRequest } from 'next/server';
import { createMiddlewareClient } from '@/lib/db/supabase-middleware';
import {
  defaultLocale,
  isLocale,
  resolvePublicLocale,
  LOCALE_COOKIE,
  LOCALE_HEADER,
  stripLocale,
} from '@/lib/i18n/config';

/**
 * Middleware does two things:
 *  1. Refreshes the Supabase auth session on every request.
 *  2. Handles locale routing: ensures every public/auth path carries a
 *     locale prefix (en/es), defaulting to the saved cookie or English.
 *     /newsroom paths are NOT locale-prefixed (the newsroom is an internal
 *     tool with a single interface language, set per user).
 */
export async function middleware(request: NextRequest) {
  // The authenticated multimedia preview must never touch production or use mock authentication.
  if(process.env.VERCEL_GIT_COMMIT_REF==='review/multimedia-2026-12-15'&&(process.env.VERCEL_ENV!=='preview'||process.env.NEXT_PUBLIC_SUPABASE_URL!=='https://mfyxyyclygeeklvbhawi.supabase.co'||process.env.DEV_AUTH_BYPASS!=='false'||process.env.SUPABASE_SERVICE_ROLE_KEY!=='preview-disabled'))return new NextResponse('Isolated review configuration required',{status:503});
  // The design preview is anonymous and read-only; no account, newsroom, or mutation endpoints.
  if(process.env.VERCEL_ENV==='preview'&&process.env.VERCEL_GIT_COMMIT_REF==='design/public-header-2026-12-12'){
    const path=request.nextUrl.pathname;
    if(!['GET','HEAD'].includes(request.method)||/^\/(?:api|newsroom|account)(?:\/|$)/.test(path)||/^\/(?:en|es)\/(?:auth|account|staff-invite|newsletter-preference)(?:\/|$)/.test(path))return new NextResponse('Read-only design preview',{status:403});
  }
  // Derive the locale from the route, never from a caller-supplied header.
  // The refreshed middleware response forwards the same request headers.
  const segment=request.nextUrl.pathname.split('/').filter(Boolean)[0];
  request.headers.set(LOCALE_HEADER,isLocale(segment)?segment:defaultLocale);
  const { client, getResponse } = createMiddlewareClient(request);

  // Refresh the session — this also sets updated auth cookies on the response.
  const {data:{user},error:authError}=await client.auth.getUser();
  const response = getResponse();

  const pathname = request.nextUrl.pathname;

  // ---- Locale handling -------------------------------------------------
// Skip locale routing for Next internals, API routes,
// the Newsroom, and the authenticated reader account.
// Newsroom and account language come from the user's
// preferred profile locale.
  const isAccountRoute =
  pathname ===
    '/account' ||
  pathname.startsWith(
    '/account/'
  );

const isInternal =
  pathname.startsWith(
    '/_next'
  ) ||
  pathname.startsWith(
    '/api'
  ) ||
  pathname.includes(
    '.'
  ) ||
  pathname.startsWith(
    '/newsroom'
  ) ||
  isAccountRoute;

  if (!isInternal) {
    const firstSegment = pathname.split('/').filter(Boolean)[0];
    const hasLocale = isLocale(firstSegment);

    if (!hasLocale) {
      // No locale in the URL — pick one and redirect.
      const cookieLocale = request.cookies.get(LOCALE_COOKIE)?.value;
      // First visit is English regardless of Accept-Language; an explicit URL always wins.
      let accountLocale:string|null=null;
      if(!isLocale(cookieLocale)&&process.env.CT_READER_LANGUAGE_SYNC_ENABLED==='true'&&process.env.CT_READER_ACCOUNT_ENABLED==='true'&&process.env.DEV_AUTH_BYPASS!=='true'&&!authError&&user&&!user.is_anonymous&&user.email_confirmed_at){
        try{
          // Keep the generated legacy Database type out of this narrow read;
          // validate the actual returned scalar before using it.
          const db=client as unknown as SupabaseClient;
          const {data,error}=await db.from('profiles').select('preferred_locale').eq('id',user.id).maybeSingle();
          const preference:unknown=data?.preferred_locale;
          if(!error&&typeof preference==='string'&&isLocale(preference))accountLocale=preference;
        }catch{/* use English if preference unavailable */}
      }
      const locale = resolvePublicLocale(cookieLocale,accountLocale);

      const rest = stripLocale(pathname);
      const url = request.nextUrl.clone();
      url.pathname = `/${locale}${rest === '/' ? '' : rest}`;
      url.search = request.nextUrl.search;
      const redirect = NextResponse.redirect(url);
      // Preserve auth cookie updates from the middleware client.
      response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
      return redirect;
    }

    // Persist the chosen locale for next visit.
    // A speculative prefetch must not overwrite a reader's saved preference.
    const prefetch=request.headers.has('next-router-prefetch')||request.headers.get('purpose')==='prefetch'||request.headers.get('sec-purpose')?.includes('prefetch');
    if(!prefetch)response.cookies.set(LOCALE_COOKIE, firstSegment, {
      path: '/',
      maxAge: 60 * 60 * 24 * 365,
      sameSite: 'lax',
      secure: request.nextUrl.protocol==='https:',
    });
    response.headers.set(LOCALE_HEADER, firstSegment);
  }

  return response;
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
