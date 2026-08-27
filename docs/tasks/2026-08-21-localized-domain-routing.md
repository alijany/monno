# Task — Serve Persian and English on dedicated domains

**Written:** 2026-08-21 · **Product backlog:** none
**Depends on:** nothing
**Source:** Founder-approved domain architecture from the 2026-08-21 Instagram integration discussion

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/pwa/AGENTS.md`; `docs/engine/localization.md`; the routing, proxy, locale
configuration, container build, and deployment files named below; and the repository-local
Next.js proxy and internationalization guides only if framework behavior needs confirmation.
**Do not read:** Instagram OAuth implementation, authentication internals, product feature
pages, crawler code, or `docs/archive/`.

**Files and precedents.**

```text
apps/pwa/src/i18n/i18n.routing.ts              next-intl routing definition
apps/pwa/src/i18n/i18n.config.ts               supported locales and locale-cookie contract
apps/pwa/src/i18n/i18n.navigation.ts           localized navigation helpers
apps/pwa/src/proxy.ts                           locale precedence, redirects, and request headers
apps/pwa/src/app/[locale]/layout.tsx            locale validation and document lang/dir output
apps/pwa/src/i18n/i18n.component.locale-probe.tsx
                                                 weak-locale client correction behavior
apps/pwa/.env.example                           public PWA build-time configuration contract
apps/pwa/Dockerfile                             public build arguments
docker-compose.yml                              PWA build arguments and Traefik host routing
scripts/deploy-offline.sh                       production PWA image build arguments
apps/pwa/node_modules/next/dist/docs/01-app/01-getting-started/16-proxy.md
                                                 installed Next.js proxy behavior
apps/pwa/node_modules/next/dist/docs/01-app/02-guides/internationalization.md
                                                 installed Next.js domain-routing guidance
```

**Task-specific invariants.**

- The supported locale set remains exactly `fa` and `en`; Persian remains the default for
  unmatched development hosts.
- A configured production hostname is an authoritative locale signal. Cookies,
  `Accept-Language`, timezone probing, and stale path prefixes must not change that domain's
  locale.
- Public production URLs are locale-prefix-free. The existing prefix behavior remains the
  fallback for localhost and other unmatched development hosts.
- Keep static generation for both locale trees and keep navigation on
  `@/i18n/i18n.navigation`; domain routing must not introduce a language switcher.

## 1. Outcome

Persian users can use a dedicated Persian website hostname and English users can use a
dedicated English website hostname while both domains continue to serve the same Next.js
application. Each configured hostname renders its assigned locale at clean, prefix-free
URLs, and local development retains the existing `/` and `/en` behavior.

## 2. Evidence and reason

Observed behavior: `apps/pwa/src/i18n/i18n.routing.ts` currently uses one host-independent
`localePrefix: 'as-needed'` routing definition, and `apps/pwa/src/proxy.ts` chooses a locale
from override, path, cookie, header, and timezone signals. The proxy can therefore select a
locale that conflicts with the hostname; it also redirects a global locale override only by
changing the pathname.

Observed deployment constraint: `docker-compose.yml` currently routes the PWA with one
`DOMAIN` value, and the PWA image receives only `NEXT_PUBLIC_API_URL` as a public build
argument. There is no build-time contract for two public website hosts.

Approved reason: the Persian and English customer surfaces must be visibly separate for a
clearer user experience, while remaining one application and preserving the current local
development workflow.

## 3. Decided behavior

1. Add `NEXT_PUBLIC_FA_DOMAIN` and `NEXT_PUBLIC_EN_DOMAIN` as the two public website host
   settings. Each value is a bare `host` or `host:port`, with no scheme, path, query, or
   trailing slash.
2. Domain mode is enabled only when both settings are present. If neither is present, retain
   the current host-independent prefix routing. If exactly one is present, the values are
   equal, or either value is malformed, fail configuration with a clear error rather than
   silently selecting a locale.
3. In domain mode, configure next-intl with two domains:
   - `NEXT_PUBLIC_FA_DOMAIN`: `defaultLocale: 'fa'`, locales `['fa']`, and no public locale
     prefix.
   - `NEXT_PUBLIC_EN_DOMAIN`: `defaultLocale: 'en'`, locales `['en']`, and no public locale
     prefix.
   Keep the global `as-needed` prefix behavior for unmatched development hosts.
4. Normalize host comparison for case and an optional trailing dot while retaining an
   explicit port. Do not infer or hard-code schemes; the current request determines the
   redirect scheme locally, and production TLS termination supplies HTTPS.
5. On either configured host, the host-selected locale wins over path, locale cookie,
   `Accept-Language`, timezone, and previous probe state. Set the existing locale-source
   signal to `strong` so `LocaleProbe` cannot reverse that choice.
6. Canonicalize cross-locale paths. A request for an English-prefixed path on the Persian
   host redirects to the English host with the locale prefix removed; the symmetric case
   redirects to the Persian host. Preserve the locale-neutral pathname, query string, and
   port semantics. Do not copy a locale prefix onto a configured production URL.
7. Keep the existing global locale override mechanism. In domain mode, an override that
   differs from the current host redirects to the assigned domain while preserving the
   locale-neutral pathname and query. An override matching the current host stays on that
   host. On unmatched hosts, retain the current pathname-based redirect behavior.
8. Generate canonical and alternate-language metadata against the two public domains in
   domain mode. Persian URLs use the Persian host, English URLs use the English host, and
   neither public URL includes `/fa` or `/en`.
9. Pass both settings through the PWA Docker build and offline deployment path. Route the
   PWA Traefik service for both configured website hosts. This repository change supplies
   the host rules only; it does not provision DNS records or certificates.
10. Do not change login/session semantics. The current bearer-token flow remains separate
    per browser origin, and this task does not attempt cookie sharing or single sign-on
    across registrable domains.

## 4. Scope

**In:**

- next-intl domain configuration and proxy canonicalization for the `fa` and `en` hosts.
- Locale-source behavior needed to keep configured domains authoritative.
- Cross-domain canonical/alternate metadata for existing localized routes.
- Public environment examples, Docker build arguments, offline image build arguments, and
  PWA Traefik host rules needed to deploy the same image on both website domains.
- Focused automated coverage for domain selection, canonical redirects, query preservation,
  invalid configuration, and unmatched-host fallback.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Instagram OAuth return routing and API CORS | Owned by the dependent Instagram/API brief. |
| Live DNS, TLS, and reverse-proxy rollout | These require deployment access and remain founder-owned operations. |
| Shared login or SSO across domains | Separate registrable domains do not share browser storage; no SSO requirement was approved. |
| An asset/CDN hostname | Static asset topology does not affect locale ownership. |
| Internationalized domain names or Punycode conversion | The approved configuration uses deployment-provided ASCII host values. |
| Localized slugs, new translations, or a language switcher | Product content and navigation scope are unchanged. |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

- `pnpm --filter pwa lint` passes, and its auto-fix diff contains no unrelated changes.
- `pnpm --filter pwa build` succeeds with both domain variables configured and still
  generates both locale trees; it also succeeds with both variables absent in the existing
  development fallback mode.
- With the Persian host configured, `/` renders an HTML document with `lang="fa"` and
  `dir="rtl"` even when the request prefers English and carries a stale English locale
  cookie. The English host symmetrically renders `lang="en"` and `dir="ltr"` against
  Persian preference signals.
- `/en/<path>?<query>` on the Persian host redirects to the same locale-neutral path and
  query on the English host; the symmetric Persian-prefix case redirects to the Persian
  host. The resulting configured-domain URL has no locale prefix.
- A global locale override changes domains in domain mode without losing pathname or query,
  while an unmatched localhost host retains `/` for Persian and `/en` for English.
- Rendered canonical and `hreflang` URLs for one representative localized page point to the
  correct pair of hosts without locale prefixes.
- Starting or building with only one domain, duplicate domains, a scheme, or a path in a
  domain value fails with a configuration error that identifies the invalid setting.
- The rendered navigation contains no user-facing locale switcher, and an existing localized
  route still works through `@/i18n/i18n.navigation`.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/localization.md` — update the constraints, locale precedence, URL, and layout/runtime sections for authoritative domain routing and development fallback. |
| Milestone status, blocker, or next step | None. |
| Product scope, priority, or gate | None. |
