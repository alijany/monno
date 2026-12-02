import createMiddleware from 'next-intl/middleware';
import { NextResponse, type NextRequest } from 'next/server';
import {
  LOCALE_COOKIE,
  LOCALE_COOKIE_MAX_AGE,
  LOCALE_SOURCE_COOKIE,
  defaultLocale,
  isLocale,
  type Locale,
} from '@/i18n/i18n.config';
import { routing } from '@/i18n/i18n.routing';
import { negotiationConfidence } from '@/i18n/i18n.util.negotiate';
import { resolveLocaleOverride } from '@/i18n/i18n.util.override';
import {
  storefrontParentHost,
  storefrontSlugFromHost,
} from '@/config/storefront.config';

/**
 * Locale negotiation, done once at the edge.
 *
 * Lives in `proxy.ts` rather than `middleware.ts`: Next.js 16 renamed the file
 * convention. Same execution model, same position in front of the cache.
 *
 * This is the whole reason the app can stay statically rendered. The language
 * is decided *before* the cache is consulted and expressed as a URL, so every
 * page below is a plain per-locale static render rather than a per-request SSR
 * that has to inspect headers. Nothing downstream reads `accept-language`.
 *
 * Precedence:
 *   1. global override        (env var, the cached remote setting, or — while
 *                              `localeDetectionEnabled` is off — the default
 *                              locale, so 2–5 are currently dormant)
 *   2. `/en/...` URL prefix   (explicit link, crawler, hreflang alternate)
 *   3. `NEXT_LOCALE` cookie   (an earlier negotiation, or the timezone probe)
 *   4. `accept-language`      (the common first-visit path)
 *   5. default locale
 *
 * Steps 2–5 are next-intl's own resolution order; we layer 1 on top and record
 * how confident 4 was for the timezone probe to pick up.
 *
 * Partner storefront hosts (`<slug>.<STOREFRONT_PARENT_HOST>`) are a second
 * host class: locale is negotiated exactly as above, then the request is
 * rewritten onto the internal `/[locale]/s/<slug>` routes while the browser
 * keeps its URL. On every other host those internal routes do not exist.
 */

const intlMiddleware = createMiddleware(routing);

const cookieOptions = {
  maxAge: LOCALE_COOKIE_MAX_AGE,
  sameSite: 'lax',
  path: '/',
} as const;

/** `/en/tours` → `/tours`. Leaves already-unprefixed paths alone. */
function stripLocalePrefix(pathname: string): string {
  const segments = pathname.split('/');
  if (isLocale(segments[1])) {
    const rest = segments.slice(2).join('/');
    return rest ? `/${rest}` : '/';
  }
  return pathname;
}

/**
 * A tour detail URL, in either locale (`/tours/12`, `/en/tours/12`).
 *
 * Matched on the *shape* of the path rather than on the tour's data, because
 * the middleware has neither the tour nor a reason to fetch one: every tour
 * URL is single-language, so the rule is the same for all of them.
 */
function isTourDetailPath(pathname: string): boolean {
  return /^\/tours\/[^/]+$/.test(stripLocalePrefix(pathname));
}

/**
 * Drops next-intl's `Link: rel="alternate"; hreflang=...` header on tour
 * pages.
 *
 * `alternateLinks` is right for the pages this product writes and translates,
 * and the header saves hand-rolling hreflang tags on all of them. It is wrong
 * for a tour: crawled agency text is never translated, so `/en/tours/12` is a
 * 404 for a Persian tour, not an English version of it. Announcing the pair
 * as alternates tells a crawler a translation exists that never will
 * (docs/engine/localization.md §"Crawled content").
 *
 * Stripped here rather than turned off in `routing.ts` because the setting is
 * global and the exception is one route.
 */
function stripTourAlternateLinks(
  pathname: string,
  response: NextResponse
): NextResponse {
  if (isTourDetailPath(pathname)) response.headers.delete('Link');
  return response;
}

/** Internal storefront routes, in either locale (`/s/x`, `/en/s/x/tours/1`). */
function isStorefrontRoute(pathname: string): boolean {
  const path = stripLocalePrefix(pathname);
  return path === '/s' || path.startsWith('/s/');
}

/**
 * A path no route matches, so Next renders its 404. Used to make the internal
 * storefront routes unreachable from any host but a storefront's own.
 */
function notFoundRewrite(request: NextRequest): NextResponse {
  return NextResponse.rewrite(
    new URL(`/${defaultLocale}/_not-a-route`, request.url),
  );
}

/**
 * Moves a negotiated response onto the storefront routes.
 *
 * A redirect (an `/en` visitor on an unprefixed URL, say) is returned as is:
 * its target is on the same host and is rewritten when it is requested.
 * Otherwise next-intl has either rewritten to `/<locale>/<path>` or let a
 * prefixed path through, so the internal path is always locale-first; the
 * slug goes right after the locale. Its headers and cookies are kept.
 */
function rewriteToStorefront(
  request: NextRequest,
  response: NextResponse,
  slug: string,
): NextResponse {
  if (response.headers.has('location')) return response;

  const rewritten = response.headers.get('x-middleware-rewrite');
  const internal = rewritten
    ? new URL(rewritten).pathname
    : request.nextUrl.pathname;
  const segments = internal.split('/').slice(1);
  const locale = isLocale(segments[0]) ? segments.shift()! : defaultLocale;
  const rest = segments.filter(Boolean).join('/');

  const target = new URL(request.nextUrl);
  target.pathname = `/${locale}/s/${slug}${rest ? `/${rest}` : ''}`;

  const headers = new Headers(response.headers);
  headers.delete('x-middleware-next');
  headers.delete('x-middleware-rewrite');
  return NextResponse.rewrite(target, { headers });
}

/** Applies the `as-needed` prefix rule: the default locale stays unprefixed. */
function localePath(pathname: string, locale: Locale): string {
  if (locale === defaultLocale) return pathname;
  return pathname === '/' ? `/${locale}` : `/${locale}${pathname}`;
}

export default async function proxy(request: NextRequest) {
  const slug = storefrontSlugFromHost(
    request.headers.get('host'),
    storefrontParentHost(),
  );

  // A storefront host can only ever reach its own storefront: its `/s/...`
  // becomes `/s/<slug>/s/...`, which is no route. Every other host — the
  // parent host included — must not reach these routes at all.
  if (!slug && isStorefrontRoute(request.nextUrl.pathname)) {
    return notFoundRewrite(request);
  }

  const response = await negotiate(request);
  return slug ? rewriteToStorefront(request, response, slug) : response;
}

async function negotiate(request: NextRequest): Promise<NextResponse> {
  const override = await resolveLocaleOverride(request.nextUrl.origin);

  if (override) {
    // A URL prefix outranks the cookie inside next-intl, so pinning the cookie
    // alone would still let a bookmarked `/en/...` defeat a global override.
    // Redirect such URLs onto the override's path first.
    const target = localePath(stripLocalePrefix(request.nextUrl.pathname), override);

    if (target !== request.nextUrl.pathname) {
      const url = new URL(request.nextUrl);
      url.pathname = target;
      const redirect = NextResponse.redirect(url);
      redirect.cookies.set(LOCALE_COOKIE, override, cookieOptions);
      return redirect;
    }

    // Highest-priority input next-intl accepts, so it agrees with our decision.
    request.cookies.set(LOCALE_COOKIE, override);
    const response = intlMiddleware(request);
    response.cookies.set(LOCALE_COOKIE, override, cookieOptions);
    // 'strong' stops the timezone probe from second-guessing an admin decision.
    response.cookies.set(LOCALE_SOURCE_COOKIE, 'strong', cookieOptions);
    return stripTourAlternateLinks(request.nextUrl.pathname, response);
  }

  const response = intlMiddleware(request);
  response.cookies.set(
    LOCALE_SOURCE_COOKIE,
    negotiationConfidence(request.headers.get('accept-language')),
    cookieOptions
  );
  return stripTourAlternateLinks(request.nextUrl.pathname, response);
}

export const config = {
  /*
   * Page routes only. Keeping `_next`, the proxied API and anything with a file
   * extension out of the matcher means the middleware does not run per asset —
   * it costs one invocation per navigation, not per request.
   */
  matcher: ['/((?!api|_next|_vercel|.*\\..*).*)'],
};
