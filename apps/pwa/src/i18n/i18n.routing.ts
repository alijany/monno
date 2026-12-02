import { defineRouting } from 'next-intl/routing';
import {
  LOCALE_COOKIE,
  LOCALE_COOKIE_MAX_AGE,
  defaultLocale,
  localeDetectionEnabled,
  locales,
} from './i18n.config';

/**
 * Routing rules shared by the middleware and the navigation helpers.
 *
 * `localePrefix: 'as-needed'` is the load-bearing choice here. The default
 * locale (fa) keeps its current unprefixed URLs — `/tours`, `/privacy`,
 * `/terms` are already live and referenced from Meta's app settings and the
 * legal pages, so renaming them to `/fa/tours` would break them. Additional
 * locales get a prefix (`/en/tours`), which gives each language a distinct,
 * separately cacheable URL.
 *
 * `localeDetection` follows `localeDetectionEnabled`. When on, next-intl resolves cookie → `accept-language` →
 * default. `src/middleware.ts` layers the admin override and the confidence
 * marking on top by writing the resolved value into the *request* cookie
 * before delegating here, which takes priority over `accept-language`.
 */
export const routing = defineRouting({
  locales,
  defaultLocale,
  localePrefix: 'as-needed',
  localeDetection: localeDetectionEnabled,
  localeCookie: {
    name: LOCALE_COOKIE,
    maxAge: LOCALE_COOKIE_MAX_AGE,
    sameSite: 'lax',
  },
  // Emits the `Link: <...>; rel="alternate"; hreflang="..."` response header so
  // crawlers discover the other language without us hand-rolling hreflang tags.
  // Off while `/en` only redirects: there is no other language to announce.
  alternateLinks: localeDetectionEnabled,
});
