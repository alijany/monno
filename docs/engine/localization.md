# Localization

**Status:** infrastructure landed; product-copy migration is in progress. This document
owns the localization contract. “E8” remains the stable backlog ID for the parked B2C
index in `docs/product/mvp.md`.

## Current behavior: Persian for everyone

**Founder decision 2026-12-02.** The site has a default language, Persian. Every visitor gets
it whatever their browser, saved cookie or timezone says, and `/en/...` redirects to the
Persian page. Changing language will be a manual choice by the visitor; that control is not
built yet and needs its own brief.

- The switch is `localeDetectionEnabled` in `i18n.config.ts`, currently `false`. It makes
  `resolveLocaleOverride()` fall back to `defaultLocale`, so the existing override path pins
  every request on the main site and on partner storefronts.
- While it is off, only Persian URLs are announced: `servedLocales` drives the hreflang
  metadata and the sitemap, and the `Link` alternates header is off.
- English catalogs, formats and routes stay maintained. To check English locally, set
  `LOCALE_OVERRIDE=en` and restart the frontend; it outranks the default.
- The automatic design described below is kept but dormant. It replaces no part of the
  current behavior until the switch is turned on.

## The constraint that shaped everything

Three requirements pull against each other:

1. the language is detected automatically, from the visitor's locale or timezone;
2. visitors cannot choose a language themselves — no switcher, anywhere;
3. SSR performance stays a priority.

(1) and (3) conflict. Detecting the language from a request header *inside a page* makes
that page dynamic: Next.js's full-route cache does not vary on `Accept-Language`, so every
page would drop from cached static HTML to a server render per visit.

The resolution: **decide once at the edge, express the decision as a URL.** `proxy.ts` (the
file Next.js 16 renamed `middleware` to) negotiates before the cache is consulted and routes
to a per-locale path. Every page below is an ordinary static render, one per language, and
nothing downstream reads a header.

The `/en` prefix is therefore a **cache key, not a user-facing choice** — requirement (2) is
about the interface, not the address bar. The default locale (`fa`) keeps its unprefixed
URLs, so `/tours`, `/privacy` and `/terms`, which Meta's app settings reference, are
unchanged. Build output confirms every route is `● (SSG)` in both languages.

## Why the timezone is a correction, not an input

No HTTP header carries the timezone; only `Intl.DateTimeFormat().resolvedOptions()` knows
it. Making it a primary input would force a client round trip before first paint. So
`Accept-Language` is primary and the timezone only *corrects* a weak result:

- the middleware records its confidence in a `locale_src` cookie — `strong` when the browser
  named a language we ship, `weak` when we fell back;
- `LocaleProbe` (a client component) acts only on `weak`, reads the timezone, and pins the
  corrected locale in a cookie — **at most once per visitor**, since the next request is then
  `strong`;
- crawlers do not run JS, so they always get the deterministic header-derived render.

The case this exists for: a visitor in Iran whose device locale is left at `en-US`. The
header implies English, `Asia/Tehran` implies Persian, and Persian is the better answer.

## Precedence

```
1. global override         env var, remote setting, or the default locale while
                           detection is off (steps 2–5 are then dormant)
2. /en/... URL prefix      explicit link, crawler, hreflang alternate
3. NEXT_LOCALE cookie      an earlier negotiation, or the timezone probe
4. accept-language         the common first-visit path
5. default locale (fa)
```

Steps 2–5 are next-intl's own order. `src/proxy.ts` layers 1 on top and records how
confident 4 was.

The same precedence applies on every host. A partner storefront host
(`<slug>.<STOREFRONT_PARENT_HOST>`) is a second host class: after negotiation the proxy
rewrites it onto the internal `/[locale]/s/<slug>` routes, so `fa` stays unprefixed and
`/en` prefixed there too, still with no switcher (`docs/engine/partner-sales.md`
§Storefront hosting and pages). Brief 015's per-locale production hosts would be a third.

## The global override

Two layers, so there is both a runtime toggle and a lever that still works when the backend
is the thing that is broken.

| Layer | Where | Effect |
|---|---|---|
| `LOCALE_OVERRIDE=en` | env var | Deploy-time kill switch. Zero runtime cost, no network. Outranks everything. |
| `GET {API}/settings/locale-override` | API | Flip the language for all users from the admin console with no redeploy. Requires `LOCALE_OVERRIDE_REMOTE=true`. Cached in-process for 60s. |

The override is absolute: it beats the header, beats an explicit `NEXT_LOCALE` cookie, and
redirects bookmarked URLs in the other language onto its path. Verified both directions.

The remote endpoint is **not implemented in `core-api` yet** — opt-in, off by default:

```
GET /api/v1/settings/locale-override
200 { "locale": "fa" | "en" | null }     // null = negotiate normally
```

Any failure (non-200, timeout, malformed body) falls through to normal negotiation. A
language nobody asked for beats a 500.

## Calendars

`Intl` and date-fns split the work, and the split is the whole design:

| Job | Handled by | Why |
|---|---|---|
| **Display** — `۱۹ مرداد ۱۴۰۵` vs `10 August 2026` | `Intl` / `useFormatter()` | `Intl` resolves `fa` to the Persian calendar and `en` to the Gregorian one by itself. No branching. |
| **Arithmetic** — month grids, "start of month", "add a month" | `calendarFns(locale)` in `i18n.util.calendar.ts` | Genuinely differs: Mordad 1st is not August 1st and the grids do not line up. `Intl` cannot do this. |

So the planner and the shared `Calendar` molecule draw a **Jalali** month under `fa` and a
**Gregorian** one otherwise — including week start (Saturday for Persian, Sunday otherwise)
and weekday initials, derived from `Intl` rather than hardcoded. For `fa` that reproduces the
previous hand-written `['ش','ی','د','س','چ','پ','ج']` exactly. Verified for 2026-08-07:

```
fa   heading ۱۴۰۵ مرداد   row ش ی د س چ پ ج   first cell Sat 2026-07-18   Mordad 1 = 2026-07-23 ✓ in grid
en   heading August 2026  row S M T W T F S   first cell Sun 2026-07-26   Aug 1    = 2026-08-01 ✓ in grid
```

One deliberate exception: `dayKey()` — the map key bucketing posts into cells — is **always
Gregorian**. It is internal and never displayed, and both calendars agree on which 24-hour
Tehran window an instant falls in, so pinning it removes any chance of grid and posts
bucketing under different labels mid-render.

`date-fns-jalali` is therefore still a dependency, but only for arithmetic.

## Layout

```
src/
  i18n/
    i18n.config.ts        locales, direction, timezone map, cookie names  ← the knob file
    i18n.routing.ts       next-intl routing (localePrefix: 'as-needed')
    i18n.navigation.ts    locale-aware Link / useRouter / usePathname
    i18n.request.ts       per-request config; loads the catalog
    i18n.formats.ts       shared date/number presets
    i18n.util.negotiate.ts   confidence scoring of accept-language
    i18n.util.override.ts    the admin override, with its cache
    i18n.util.calendar.ts    Jalali vs Gregorian arithmetic, weekday labels
    i18n.component.locale-probe.tsx   one-shot timezone correction
    i18n.types.d.ts       makes message keys type-safe
  messages/
    fa.json               default locale — the source of truth for key shape
    en.json
  proxy.ts                negotiation, at the edge (Next 16 renamed `middleware`)
  app/[locale]/...        every route
```

## Rules

**Keeping pages static.** `i18n.request.ts` resolves the locale from `next/root-params` and
deliberately never touches the `requestLocale` param. That is the whole mechanism: next-intl
passes `requestLocale` as a lazy getter falling back to the `x-next-intl-locale` **header**,
and touching it opts every route out of prerendering. Pages therefore need no
`setRequestLocale`; `generateStaticParams` returning the locale list is enough.

⚠️ **Do not verify this from the build summary.** If the locale starts coming from the header
again the failure is silent — the summary still prints `● (SSG)` while emitting no HTML.
Check the artefacts:

```bash
find .next/server/app -name '*.html' | wc -l   # expect 44
ls .next/server/app/{fa,en}/privacy.html
```

Measured, not assumed: on Next 15.5.20 a page that dropped `setRequestLocale` for root params
kept its `●` marker and lost its HTML.

**Navigation.** Import `Link`, `useRouter` and `usePathname` from `@/i18n/i18n.navigation`,
never from `next/link` or `next/navigation`. Beyond keeping the prefix on the URL, next-intl's
`usePathname` returns the path *without* the locale prefix — which is what active-route
comparisons need, since the plain one returns `/en/dashboard` and breaks them.

**Client payload.** The root layout ships only `ROOT_CLIENT_NAMESPACES` (`common`, `nav`,
`footer`, `format`, `calendar`). Area-specific namespaces are added by that area's own layout
(see `app/[locale]/dashboard/layout.tsx`), so a marketing-page reader never downloads
dashboard strings. Add new namespaces the same way rather than widening the root.

**Numbers and dates.** Use `useFormatter()`; never `toLocaleString('fa-IR')`. `Intl` resolves
bare `fa` to the Persian numbering system *and* the Jalali calendar, so `format.dateTime(d)`
gives `۱۶ مرداد ۱۴۰۵` under `fa` and a Gregorian date under `en` with no branching. The render
timezone is fixed to `BUSINESS_TIME_ZONE` (`Asia/Tehran`) — without it the server formats in
the container's zone and the browser in the visitor's, which is both a hydration mismatch and
request-dependent output.

**Currency values are not converted; their display is localised.** A tour priced in Toman,
Rial or dollars keeps that denomination in every language. Format amounts with
`useFormatter()` and currency labels with `useCurrencyFormatter()` from
`src/libs/format/format.util.ts`. IRT is a market convention rather than ISO 4217, so it uses
the global `format.unit` message (`تومان` / `Toman`); IRR, USD, EUR and AED use
`Intl.DisplayNames`; an unknown code stays visible as its normalized code rather than being
guessed. For fixed Toman-only costs keep the unit inside the message (`"{amount} ت"`) —
unit placement is a translator decision.

**Bidi.** `<html dir>` is set per locale, activating Tailwind's `rtl:`/`ltr:` variants. Use
logical utilities — `ms/me`, `ps/pe`, `start/end`, `text-start/text-end`, `border-s/border-e`
— not `ml/mr` or `left/right`. Prefer `gap-*` over `space-x-* space-x-reverse`, which does not
flip. Transforms do not follow `dir` and need an explicit `rtl:` variant (see the drawer in
`layout.component.navbar.tsx`).

**Phone numbers.** Person-entered phone fields use the shared `PhoneInput`, built on
`react-phone-number-input`: country and calling code are explicit, Iran is inferred for the
Tehran timezone, and otherwise the browser's region is preferred over the UI language.
Placeholders never imply an Iranian `09…` format. The PWA validates and sends E.164 (`+989…`,
`+44…`) with `libphonenumber-js`; API DTOs validate the same international contract and
persisted phone identities remain E.164. Country labels rendered during SSR come from the
library's fixed catalog; browser-localized names replace them only after hydration so differing
ICU versions cannot produce a text mismatch.

## Adding a language

1. add it to `locales` in `i18n.config.ts`
2. add its direction to `localeDirection`
3. add `src/messages/<locale>.json` — TypeScript lists every missing key
4. register it in `messageCatalogs` in `i18n.request.ts` with a literal JSON import so Next
   tracks catalog edits during development

## Adding a string

1. add the key to `src/messages/fa.json` (the shape is type-checked from here)
2. add it to `en.json`
3. `const t = useTranslations('namespace')`, then `t('key')` — same in server and client
   components

## API errors

`core-api` returns an error **code**, not a translated sentence:

```jsonc
{ "statusCode": 409,
  "code": "agency.member.limit_reached",
  "params": { "limit": 10 },
  "message": "An agency can have at most 10 members." }
```

- `code` is dot-delimited `domain.subject.reason` and matches a key under `errors.*` in
  `fa.json`/`en.json`. Throw with the per-status subclasses in
  `apps/core-api/src/libs/error/error.exception.coded.ts`.
- `params` carries interpolation values only — `{ limit: 10 }` travels, "at most 10 members"
  does not, because only the client knows which language to render it in. `{limit}` is a plain
  ICU argument, not `{limit, number}`, so it renders Latin digits in both locales; use
  `{x, number}` only where Persian digits are wanted.
- `message` is **required and English on every domain** — the fallback for a consumer that is
  not the PWA, and what lands in operator records such as `CrawlJobEntity.error`. Translated
  copy lives only in the catalog.
- `CodedExceptionFilter` (registered in `main.ts`) normalises every `HttpException` body. It is
  scoped to `HttpException` so an unexpected throw stays with Nest's default handler, which
  already logs it and answers a bare 500. A failure with per-item detail keeps its own body and
  just adds `code`.
- A refusal another module supplies the reason for passes the *parts*, not a sentence:
  `CrawlGate.blockReason` returns `{ code, message, params }` because its callers differ — one
  throws HTTP, the other cancels a job and writes `message` into `CrawlJobEntity.error`.

### Validation

`createValidationPipe()` gives every `class-validator` refusal `code: "validation.failed"` plus
`issues: [{ field, rules }]` — a dotted DTO path and the constraint keys, never rendered copy.
Apply it through the two exported pipe lists, never as a class-level `@UsePipes`:

- **`formPipes`** — `@Body(...formPipes)` for anything a person typed. Normalises Persian and
  Arabic numerals *before* validating, the only order that works: Nest runs controller pipes
  ahead of parameter pipes, so a class-level validation pipe refuses `۱۸۹۸۰۰۰۰` for `isNumber`
  before `NormalizeNumbersPipe` can fix it.
- **`validationPipes`** — `@Query(...validationPipes)`, and `@Body(...validationPipes)` for a
  body carrying a document rather than a form. A recipe `spec` or crawler `config` matches
  Persian page text with its own literals, so rewriting `۶` to `6` on the way in would stop an
  extraction rule from matching. `error.pipe.validation.ordering.spec.ts` pins both, plus the
  inverted arrangement as the counter-example.

**Never put `message:` on a validator.** `toValidationIssues` transmits only
`Object.keys(constraints)`, so the text is discarded — dead code that reads as if it reaches
someone. Adding a validator means adding its **constraint key** to both catalogs, and the key
is the library's rather than the decorator's: `@Length` emits `isLength`, `@IsISO8601` emits
`isIso8601`. Read them from class-validator's exported constants rather than guessing; custom
validators supply their own (`IsWebsiteUrl` → `isWebsiteUrl`). An unmapped key falls back to
`validation.rules.invalid` and an unmapped field to `validation.fields.generic`, so a gap
degrades quietly — which is why it needs checking rather than waiting to be reported.

### The framework's own refusals

Coded too, because a body with no `code` makes the client render `message` verbatim — and
these were the ones an ordinary user hit most:

- **Session (401).** `JwtStrategy.validate()` only runs for a token that verified, so an
  expired, malformed or absent one got Passport's bare `Unauthorized`.
  `JwtAuthGuard.handleRequest` codes it, splitting `auth.session.expired` from
  `auth.session.invalid` because a reader can act on the difference.
- **Rate limit (429).** `ThrottlerException` carries a string payload the filter can only pass
  through uncoded. `CodedThrottlerGuard` throws `common.rate_limited`; use it in place of
  `ThrottlerGuard` at every `@UseGuards` site.
- **Upload size (413 → 400).** `FileInterceptor`'s `limits.fileSize` aborts inside the
  interceptor, so the service's coded `*.image.too_large` check never sees an oversized file.
  `UploadTooLargeFilter` is constructed per route with that route's code and limit, and answers
  the same 400 the service would have.

### On the client

Translation happens at the **display** layer, never in `fetcher` — a plain function with no
`useTranslations`, so it copies `code`/`params` onto `ApiError` and `useApiErrorMessage()` (in
`src/libs/api/`) resolves the wording: validation issues through `errors.validation.*`, other
errors through the catalog entry for `code`, then the API's `message`, then the caller's
fallback, then `common.unknownError`. An unknown code can never render as a bare
`agency.member.limit_reached`.

**Backend `Accept-Language` negotiation was rejected.** It would create a second catalog beside
`src/messages/fa.json` — the type source for the PWA's key shape — require plumbing the
edge-negotiated locale into every request, and make the cacheable public tour endpoints
uncacheable.

## Out-of-band messages

**SMS and email are the two places the backend renders a sentence itself**, and therefore the
only backend copy catalogs: `apps/core-api/src/libs/i18n/i18n.templates.sms.ts` and
`i18n.templates.email.ts`. Everything else stays where the reader's language is known —
in-app notification bodies render client-side from `event` + `metadata`
(`notifications.md` §"The model"), and HTTP failures travel as codes.

Neither has a request behind it: no `Accept-Language`, no URL prefix, no browser — only a
phone number or an address, often days after the person was last on the site. The language
cannot be negotiated at delivery; it must have been **recorded**.

- `UserEntity.locale` is that record, written at OTP verification from the locale the client
  reported and read by nothing except message rendering. Null means `fa`, which is why no
  backfill was needed.
- It is **not a setting**. No control exposes it and no user-controlled DTO carries it. It
  records what the edge already negotiated.
- The OTP is the exception that shapes the flow: it is sent *before* a user row is guaranteed
  to exist, so `SendOtpDto` carries an optional `locale` and the send parks it beside the code
  for the verify half to persist. A send reporting nothing — or a language we do not ship —
  parks nothing, so a client that never learned to send it cannot reset an English reader to
  Persian. Email sign-in reuses the same park-and-consume pair, keyed `email:<address>`.
- **Email is the same catalog shape with one addition: a subject.** Each entry renders
  `{ subject, text, html }`, and both bodies are mandatory — a client that receives no
  `text/plain` part shows nothing. Persian bodies carry `dir="rtl"` and `lang="fa"` on the
  HTML root, because a mail client has no page around the message to inherit direction from.
  All HTML bodies pass through `i18n.email.layout.ts`, the shared transactional shell for
  preheaders, responsive email-safe layout, product identity, accessible actions and
  localized RTL/LTR presentation. Copy catalogs still own the subject and message content.
- The locale rides on the OTP request only, never as a global header — that would make every
  response vary by language and cost the public endpoints their cacheability.
- Persian is the fallback at every step. `resolveLocale()` renders `fa` for anything
  unrecognised rather than throwing: a message in the wrong language still arrives, an
  exception loses a login.

Call sites name a template and its values — `{ template, params }` — never a language. The
language is chosen at the one point that knows the recipient: the notification dispatcher, as
it writes the SMS row.

## Crawled content

Agency tour text — `title`, `origin`, `hotelName`, `flightType`, `services` — is not copy this
product writes. It is crawled from Iranian agency sites and Instagram accounts, and **is never
translated**; the product routes each visitor to the tours written in their language instead
(founder decisions 2026-08-19 and 2026-08-26).

The unit of language is the **channel**, not the tour: one agency site publishes in one
language, so `AgencyChannelEntity.contentLanguage` records it and an operator sets it on the
website-review screen, beside the decision they are already making while reading the site. It
decides where that site's tours are listed, so it is a publishing setting rather than a note.
`TourEntity.contentLanguage` is denormalized from the channel by the sink for the same reason
`hotelName` is — the public listing must not join to answer it — and re-stamped every run, so
correcting a channel moves its tours on the next crawl. Panel-entered tours have no channel
and keep the `fa` default.

The rule is one line: **the public listing serves one language at a time — the visitor's.** A
tour in the other language is not listed there at all (founder decision 2026-08-26, replacing
the earlier label-and-suppress rule). Nothing is labelled, because nothing unreadable is shown.

- **`GET /public/tours`** takes a `language` filter resolved through `resolveLocale()`, so a
  caller naming no language gets `fa` rather than a mixed listing. The PWA sends the active
  locale from `usePublicTours` rather than accepting it in `PublicTourFilters` — it is not a
  browse option, and no caller can forget it.
- **A tour is not available in the other locale (founder decision 2026-12-02).** The tour page,
  its booking page and the storefront tour page answer a real `404` when `contentLanguage` is
  not the active locale. This replaces a redirect to the tour's own locale, which looped
  forever for English visitors: the proxy sent `/tours/12` to `/en/tours/12` and the page sent
  it back. `GET /public/tours/:id` itself stays unfiltered; the PWA applies the rule.
- **While every visitor gets Persian** (§"Current behavior"), only Persian tours are reachable.
  An English tour is a `404` and is left out of the sitemap.
- **If detection is ever turned on again**, note that `en-US` counts as a `strong` signal, so
  the timezone probe does not correct a visitor in Iran with an English-language device.
- **A tour therefore has exactly one canonical URL and no language alternate.** `/en/tours/12`
  is a `404` for a Persian tour, not an English version of it, so announcing the pair as
  `hreflang` alternates would promise a translation that will never exist. `alternateLinks` in
  `i18n.routing.ts` stays on — it is right for the pages this product writes in both
  languages — and `proxy.ts` strips the `Link` header for tour paths only. The sitemap follows
  the same rule: static pages carry real fa/en alternates, tour entries carry none.
- **Only display is affected.** No column is nulled and no source text overwritten; a tour left
  out of `/en` is still listed on `/`, still crawled, still counted.

Two things stay deliberately out: translation on ingest (deferred — token cost, and the risk
to hotel names and price phrasing), and the agency-facing panel (an agency reads its own
catalogue in its own language, so this is a public-site rule only).

## Legal pages

`/privacy`, `/terms`, `/data-deletion` are translated. Each page is a thin orchestrator
picking between two content components based on `getLocale()`:

```
src/app/[locale]/privacy/
  page.tsx                   orchestrator — generateMetadata + locale switch
  privacy.content.fa.tsx     PrivacyContentFa()
  privacy.content.en.tsx     PrivacyContentEn()
```

Same shape for `terms/` and `data-deletion/`. Both languages are maintained product copy,
checked for semantic parity, factual consistency and idiomatic English. When a section or data
flow changes, update both components — nothing enforces that they stay in sync.

`getLocale()` awaits the config `i18n.request.ts` already resolved from `next/root-params`, so
it touches no request-scoped header and costs no static rendering.

`LegalDocument` (the shared shell — header, revision date, cross-nav footer) is a Server
Component reading `footer.*` and `legal.updatedAt` via `getTranslations()` directly, not
through the client provider — those strings never need to reach the browser. Its
`LEGAL_UPDATED_AT` is a plain `Date` formatted through `getFormatter().dateTime(date, 'full')`
— one instant, rendered as `۱۳ مرداد ۱۴۰۵` under `fa` and `August 4, 2026` under `en`, with no
separate date tracked per language.

## Fonts

Two typefaces, chosen per locale in `app/[locale]/layout.tsx`: Yekan Bakh for `fa`, Inter
otherwise. Latin text set in a Persian display font reads as an afterthought.

Both `next/font` loaders are called unconditionally at module scope — required, since font
loaders cannot be called conditionally — but only one is ever *active*: the body applies a
single `font-yekan` or `font-inter` class. `preload: false` is set on both deliberately;
without it Next.js emits an eager `<link rel=preload>` for both fonts on every page regardless
of locale, exactly the cross-locale payload leak the performance requirement rules out. A
declared-but-unused `@font-face` is not fetched on its own — only a preload link or matching
rendered text triggers a request — so `preload: false` plus "exactly one font class per
render" is what keeps each locale from downloading the other's font.

Checked with a real browser trace (Playwright), not read from docs:

```
fa (/):  4 Yekan Bakh files fetched, 0 Inter files
en (/en): 1 Inter file fetched (Latin subset), 0 Yekan files
```

If you touch the font setup, re-run that check. `next/font`'s CSS necessarily contains both
`@font-face` blocks (build-time, unavoidable, fine), so eyeballing the CSS will not tell you
whether a leak exists. Only a network trace will.

## What is still hardcoded

The scaffold is complete and the shared chrome is migrated. What remains is content
migration, listed so it is not mistaken for missing plumbing:

- Public marketing copy is migrated: `/`, `/about` and `/for-agencies` use the catalogs, while
  `src/config/brand.config.ts` retains only language-independent identity and contact values.
- ~1,200 lines of Persian strings across the dashboard domains, migrated per-domain using the
  pattern in `dashboard.constants.route-groups.tsx` (structure keeps a `labelKey`, wording
  moves to the catalog).
- Remaining `toLocaleString('fa-IR')` calls are concentrated in the public tour listing,
  dashboard tour management and legacy helpers in `libs/format/format.tour.ts`. Tour-detail
  amounts, all tour currency labels and the planner are done.
- ~79 physical-direction Tailwind utilities to convert to logical ones.
- Every throw site that can reach a human carries a code. The four remaining uncoded throws
  are the webhook checks in `instagram/instagram.controller.ts`: Meta reads those, no person
  does, and a code would only be noise.
