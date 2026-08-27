# Localization

**Status:** infrastructure landed; product-copy migration is in progress. This document
owns the localization contract. “E8” remains the stable backlog ID for the parked B2C
index in `docs/product/mvp.md`.

How the PWA decides what language to speak, and why it is built the way it is.

## The constraint that shaped everything

Three requirements pull against each other:

1. the language is detected automatically, from the visitor's locale or timezone;
2. visitors cannot choose a language themselves — no switcher, anywhere;
3. SSR performance stays a priority.

(1) and (3) are the conflict. Detecting the language from a request header
*inside a page* makes that page dynamic: Next.js's full-route cache does not
vary on `Accept-Language`, so every page would drop from "static HTML served
from cache" to "server render on every visit". That is precisely the regression
requirement (3) forbids.

The resolution: **decide once at the edge, express the decision as a URL.**

`proxy.ts` (the file convention Next.js 16 renamed `middleware` to) negotiates
the locale before the cache is consulted and routes to a per-locale path. Every page below is then an ordinary static render, one
per language, and nothing downstream ever reads a header.

The `/en` prefix is therefore a **cache key, not a user-facing choice**. There
is no switcher in the UI and none should be added — requirement (2) is about
the interface, not about the address bar. The default locale (`fa`) keeps its
existing unprefixed URLs, so `/tours`, `/privacy` and `/terms` — which are live
and referenced from Meta's app settings — are unchanged.

Build output confirms the result: every route is `● (SSG) prerendered as static
HTML`, in both languages.

## Why the timezone is a correction, not an input

The timezone is not knowable at the edge. No HTTP header carries it; only
`Intl.DateTimeFormat().resolvedOptions().timeZone` in the browser knows it. Any
design that makes it a primary input forces a client round trip before the
first paint.

So `Accept-Language` is the primary signal, and the timezone only *corrects* a
weak result:

- the middleware marks its confidence in a `locale_src` cookie — `strong` when
  the browser explicitly named a language we ship, `weak` when we fell back;
- `LocaleProbe` (a client component) acts only on `weak`, reads the timezone,
  and pins the corrected locale in a cookie;
- it runs **at most once per visitor** — after it pins the cookie the next
  request is `strong`;
- crawlers do not run JS, so they always get the deterministic header-derived
  render.

The case this exists for: a visitor in Iran whose device locale is left at
`en-US`. The header implies English, `Asia/Tehran` implies Persian, and Persian
is the better answer.

## Precedence

```
1. global admin override   env var, or the cached remote setting
2. /en/... URL prefix      explicit link, crawler, hreflang alternate
3. NEXT_LOCALE cookie      an earlier negotiation, or the timezone probe
4. accept-language         the common first-visit path
5. default locale (fa)
```

Steps 2–5 are next-intl's own order. `src/proxy.ts` layers 1 on top and records
how confident 4 was.

## The global override

Two layers, so there is both a runtime toggle and a lever that still works when
the backend is the thing that is broken.

| Layer | Where | Effect |
|---|---|---|
| `LOCALE_OVERRIDE=en` | env var | Deploy-time kill switch. Zero runtime cost, no network. Outranks everything. |
| `GET {API}/settings/locale-override` | API | Flip the language for all users from the admin console with no redeploy. Requires `LOCALE_OVERRIDE_REMOTE=true`. Cached in-process for 60s. |

The override is absolute: it beats the `Accept-Language` header, it beats an
explicit `NEXT_LOCALE` cookie, and it redirects bookmarked URLs in the other
language onto the override's path. Verified in both directions.

The remote endpoint is **not implemented in `core-api` yet** — it is opt-in and
off by default. The contract it must satisfy:

```
GET /api/v1/settings/locale-override
200 { "locale": "fa" | "en" | null }     // null = negotiate normally
```

Any failure (non-200, timeout, malformed body) falls through to normal
negotiation. A language nobody asked for is better than a 500.

## Calendars

`Intl` and date-fns split the work, and the split is the whole design:

| Job | Handled by | Why |
|---|---|---|
| **Display** — `۱۹ مرداد ۱۴۰۵` vs `10 August 2026` | `Intl` / `useFormatter()` | `Intl` resolves `fa` to the Persian calendar and `en` to the Gregorian one by itself. No branching needed. |
| **Arithmetic** — month grids, "start of month", "add a month" | `calendarFns(locale)` in `i18n.util.calendar.ts` | Genuinely differs between calendars: Mordad 1st is not August 1st, and the two month grids do not line up. `Intl` cannot do this. |

So the planner and the shared `Calendar` molecule draw a **Jalali** month under `fa`
and a **Gregorian** month under any other locale — including the week start
(Saturday for Persian, Sunday otherwise) and the weekday initials, which are
derived from `Intl` rather than hardcoded. For `fa` that derivation reproduces
the previous hand-written `['ش','ی','د','س','چ','پ','ج']` exactly.

Verified for 2026-08-07:

```
fa   heading ۱۴۰۵ مرداد   row ش ی د س چ پ ج   first cell Sat 2026-07-18   Mordad 1 = 2026-07-23 ✓ in grid
en   heading August 2026  row S M T W T F S   first cell Sun 2026-07-26   Aug 1    = 2026-08-01 ✓ in grid
```

One deliberate exception: `dayKey()` — the map key used to bucket posts into
calendar cells — is **always Gregorian**. It is internal and never displayed,
and both calendars agree on which 24-hour Tehran window an instant falls in, so
pinning it to one system removes any chance of the grid and the posts bucketing
under different labels mid-render.

`date-fns-jalali` is therefore still a dependency, but only for arithmetic.
Nothing formats dates for display through it any more.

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

**Keeping pages static.** `i18n.request.ts` resolves the locale from
`next/root-params` (stable in Next.js 16.3) and deliberately never touches the
`requestLocale` param. That is the whole mechanism: next-intl passes
`requestLocale` as a lazy getter that falls back to reading the
`x-next-intl-locale` **header**, and touching it would opt every route out of
prerendering. Its own source says so — *"In case the consumer doesn't read
`params.locale` ... don't attempt to read the request locale."*

Because of that, pages need no `setRequestLocale` call; `generateStaticParams`
returning the locale list is all that is required.

⚠️ **Do not verify this from the build summary.** If the locale ever starts
coming from the header again, the failure is silent: the summary still prints
`● (SSG)` for the route while emitting no HTML at all. Check the real artefacts:

```bash
find .next/server/app -name '*.html' | wc -l   # expect 44
ls .next/server/app/{fa,en}/privacy.html
```

This was measured, not assumed — on Next 15.5.20 a page that dropped
`setRequestLocale` in favour of root params kept its `●` marker and lost its
HTML.

**Navigation.** Import `Link`, `useRouter` and `usePathname` from
`@/i18n/i18n.navigation`, never from `next/link` or `next/navigation`. Beyond
keeping the prefix on the URL, next-intl's `usePathname` returns the path
*without* the locale prefix, which is what active-route comparisons need — the
plain one returns `/en/dashboard` and breaks them.

**Client payload.** The root layout ships only the namespaces listed in
`ROOT_CLIENT_NAMESPACES` (`common`, `nav`, `footer`, `format` and `calendar`) to
the client. Area-specific namespaces are added by that area's own layout (see
`app/[locale]/dashboard/layout.tsx`), so someone reading the marketing pages
never downloads dashboard strings. Add new namespaces the same way rather than
widening the root.

**Numbers and dates.** Use `useFormatter()`; do not call `toLocaleString('fa-IR')`.
`Intl` resolves bare `fa` to the Persian numbering system *and* the Persian
(Jalali) calendar, so `format.dateTime(d)` gives `۱۶ مرداد ۱۴۰۵` under `fa` and
a Gregorian date under `en` with no branching. `date-fns-jalali` is still needed
for calendar *arithmetic* (the planner), but not for display.

The render timezone is fixed to `BUSINESS_TIME_ZONE` (`Asia/Tehran`). Without a
fixed zone the server formats in the container's zone and the browser in the
visitor's, which is both a hydration mismatch and a source of request-dependent
output.

**Currency values are not converted; their display is localised.** A tour priced
in Toman, Rial or US dollars keeps that denomination in every language. Format
amounts with `useFormatter()` and currency labels with `useCurrencyFormatter()`
from `src/libs/format/format.util.ts`. IRT is a market convention rather than an
ISO 4217 code, so it uses the global `format.unit` message (`تومان` / `Toman`).
Standard codes such as IRR, USD, EUR and AED use `Intl.DisplayNames`; an invalid
or unknown code remains visible as its normalized code rather than being
guessed. For fixed Toman-only costs, keep the unit inside the message
(`"{amount} ت"`) because unit placement is a translator decision.

**Bidi.** `<html dir>` is set per locale, which activates Tailwind's `rtl:` and
`ltr:` variants automatically. Use logical utilities — `ms/me`, `ps/pe`,
`start/end`, `text-start/text-end`, `border-s/border-e` — instead of the
physical `ml/mr`, `left/right`. Prefer `gap-*` over `space-x-* space-x-reverse`,
which does not flip on its own. Transforms do not follow `dir` and need an
explicit `rtl:` variant (see the drawer in `layout.component.navbar.tsx`).

## Adding a language

1. add it to `locales` in `i18n.config.ts`
2. add its direction to `localeDirection`
3. add `src/messages/<locale>.json` — TypeScript will list every missing key

## Adding a string

1. add the key to `src/messages/fa.json` (the shape is type-checked from here)
2. add it to `en.json`
3. `const t = useTranslations('namespace')` and `t('key')` — works unchanged in
   server and client components

## API errors

`core-api` returns an error **code**, not a translated sentence. A refusal body is:

```jsonc
{ "statusCode": 409,
  "code": "agency.member.limit_reached",
  "params": { "limit": 10 },
  "message": "An agency can have at most 10 members." }
```

- `code` is dot-delimited `domain.subject.reason` and matches a key under `errors.*`
  in `fa.json`/`en.json`. Throw with the per-status subclasses in
  `apps/core-api/src/libs/error/error.exception.coded.ts`.
- `params` carries interpolation values only — `{ limit: 10 }` travels, "at most 10
  members" does not, because only the client knows which language to render it in.
- `message` stays **required**, and is written in English on every domain. It is the
  fallback for a consumer that is not the PWA, and it is also what lands in operator
  records such as `CrawlJobEntity.error`. The translated copy lives only in the catalog,
  so a reader in either language sees the catalog entry for `code`, never this string.
- `createValidationPipe()` gives every `class-validator` refusal
  `code: "validation.failed"` plus `issues: [{ field, rules }]`. `field` is a dotted
  DTO path and `rules` contains stable validator names; neither contains rendered copy.
  It is applied through the two exported pipe lists rather than by hand, and never as a
  class-level `@UsePipes`:
  - `formPipes` — `@Body(...formPipes)` for anything a person typed. It normalises
    Persian and Arabic numerals *before* validating, which is the only order that works:
    Nest runs controller pipes ahead of parameter pipes, so a class-level validation pipe
    refuses `۱۸۹۸۰۰۰۰` for `isNumber` before `NormalizeNumbersPipe` can fix it.
  - `validationPipes` — `@Query(...validationPipes)`, and `@Body(...validationPipes)` for
    a body that carries a document rather than a form. A recipe `spec` or crawler `config`
    matches Persian page text with its own literals, so rewriting `۶` to `6` on the way in
    would stop an extraction rule from ever matching.

  `error.pipe.validation.ordering.spec.ts` pins all three cases, including the inverted
  arrangement as the counter-example.
- `CodedExceptionFilter` (registered in `main.ts`) normalises every `HttpException`
  body and retains compatibility with any legacy validation pipe that still returns an
  array. It is scoped to `HttpException` so an unexpected throw stays with Nest's default
  handler, which already logs it and answers a bare 500.
- A failure with per-item detail keeps its own body and just adds `code` — the recipe
  DSL error carries its existing `issues[]`, while validation issues use the distinct
  `{ field, rules }` shape above.

The framework's own refusals are coded too, because the client falls back to rendering
`message` verbatim when there is no `code` — and those three were the ones an ordinary
user hit most:

- **Session (401).** `JwtStrategy.validate()` only runs for a token that verified, so an
  expired, malformed or absent one was answered by Passport with a bare `Unauthorized`.
  `JwtAuthGuard.handleRequest` codes it, splitting `auth.session.expired` from
  `auth.session.invalid` because a reader can act on the difference.
- **Rate limit (429).** `ThrottlerException` carries a string payload, which the filter
  can only pass through uncoded. `CodedThrottlerGuard` throws `common.rate_limited`
  instead; use it in place of `ThrottlerGuard` at every `@UseGuards` site.
- **Upload size (413 → 400).** `FileInterceptor`'s `limits.fileSize` aborts inside the
  interceptor, so the coded `*.image.too_large` check in the service never sees an
  oversized file. `UploadTooLargeFilter` is constructed per route with that route's code
  and limit, and answers the same 400 the service would have.

A refusal that another module supplies the reason for passes the *parts*, not a
sentence: `CrawlGate.blockReason` returns `{ code, message, params }` because its two
callers answer differently — one throws it as HTTP, the other cancels a queued job and
writes `message` into `CrawlJobEntity.error`. Returning a rendered sentence would have
made the HTTP half untranslatable.

The client translates at the **display** layer, never in `fetcher`: `fetcher` is a plain
function with no `useTranslations`, so it copies `code`/`params` onto `ApiError` and
`useApiErrorMessage()` (in `src/libs/api/`) resolves the wording. Validation errors first
translate each field name and rule through `errors.validation.*`; other errors use the
catalog entry for `code`, then the API's `message`, then the caller's fallback, then
`common.unknownError`. An unknown code can therefore never render as a bare
`agency.member.limit_reached` to a user, and English UI never inherits Persian validator
sentences from the API.

**Backend `Accept-Language` negotiation was rejected.** It would create a second
catalog beside `src/messages/fa.json` — which is the type source for the PWA's key
shape — and require plumbing the edge-negotiated locale into every request. The PWA's
locale is decided at the edge in `proxy.ts` and expressed as a URL; making API
responses vary by language would also make the cacheable public tour endpoints
uncacheable.

Note that `{limit}` is a plain ICU argument, not `{limit, number}`, so it renders Latin
digits in both locales — matching the Persian sentences the backend used to send. Use
`{x, number}` only where Persian digits are actually wanted.

## Out-of-band messages

**SMS is the one place the backend renders a sentence itself**, and therefore the only
backend copy catalog: `apps/core-api/src/libs/i18n/`. Everything else stays where the
reader's language is known — in-app notification bodies render client-side from `event` +
`metadata` (`notifications.md` §"The model"), and HTTP failures travel as codes.

The reason is that an SMS has no request behind it. There is no `Accept-Language`, no URL
prefix and no browser — only a phone number, often minutes or days after the person was
last on the site. So the language cannot be negotiated at delivery time; it has to have
been **recorded** earlier.

- `UserEntity.locale` is that record. It is written at OTP verification from the locale the
  client reported, and read by nothing except message rendering. Null means `fa`, which is
  why no backfill was needed.
- It is **not a setting**. There is no control for it anywhere, per requirement (2) above,
  and it is not exposed on any DTO a user controls. It is a record of what the edge already
  negotiated, not a choice.
- The OTP is the exception that shapes the flow: it is sent *before* a user row is
  guaranteed to exist, so `SendOtpDto` carries an optional `locale` and the send parks it
  beside the code for the verify half to persist. A send that reports nothing — or reports
  a language we do not ship — parks nothing, so a client that never learned to send it
  cannot reset an English reader to Persian.
- The locale rides on the OTP request only, never as a global header. A header would make
  every response vary by language and cost the public endpoints their cacheability.
- Persian is the fallback at every step. `resolveLocale()` renders `fa` for anything
  unrecognised rather than throwing: a message in the wrong language still arrives, an
  exception loses a login.

Call sites name a template and its values — `{ template, params }` — and never a language.
The language is chosen at the one point that knows who the recipient is: the notification
dispatcher, as it writes the SMS row.

## Crawled content

Agency tour text — `title`, `origin`, `hotelName`, `flightType`, `services` — is not
copy this product writes. It is crawled from Iranian agency websites and Instagram
accounts. **It is never translated** — the product routes each visitor to the tours
written in their language instead (founder decisions 2026-08-19 and 2026-08-26).

The unit of the language is the **channel**, not the tour: one agency site publishes in one
language, so `AgencyChannelEntity.contentLanguage` records it and an operator sets it on
the website-review screen, beside the decision they are already making while reading the
site. It decides where that site's tours are listed, so it is a publishing setting rather
than a note. `TourEntity.contentLanguage` is denormalized from the channel by the sink for the
same reason `hotelName` is — the public listing must not join to answer it — and is
re-stamped on every run, so correcting a channel moves its tours to the other
language's listing on the next crawl.
Panel-entered tours have no channel and keep the `fa` default.

The public projection carries it (`PublicTour.contentLanguage`), and the rule is one
line: **the public listing serves one language at a time — the visitor's.** A tour whose
text is in the other language is not listed there at all (founder decision 2026-08-26,
replacing the earlier label-and-suppress display rule). Nothing is labelled, because
nothing unreadable is shown: every card and detail page renders the agency's own wording
plainly.

- **`GET /public/tours`** takes a `language` filter and `TourPublicService.list` resolves
  it through `resolveLocale()`, so a caller that names no language gets `fa` rather than a
  mixed listing. The PWA sends the active locale from `usePublicTours` rather than
  accepting it in `PublicTourFilters` — it is not a browse option, and no caller can
  forget it.
- **`GET /public/tours/:id` is deliberately not filtered.** A link someone shared or a
  crawler indexed must keep working, so the detail endpoint answers in either language and
  the PWA reads `contentLanguage` to `router.replace()` the visitor onto that locale's
  copy of the same page. The URL prefix is a cache key, so this is a redirect between two
  renders of one tour, not a language choice offered to anyone.
- **Only display is affected.** No column is nulled and no source text is overwritten; a
  tour left out of `/en` is still listed on `/`, still crawled, and still counted.

Two things stay deliberately out. Translation on ingest — still deferred, for the token
cost and the risk to hotel names and price phrasing. And the agency-facing panel: an
agency reads its own catalogue in its own language, so this is a public-site rule only.

## Legal pages

`/privacy`, `/terms`, `/data-deletion` are translated. Each page is a thin
orchestrator that picks between two content components based on `getLocale()`:

```
src/app/[locale]/privacy/
  page.tsx                   orchestrator — generateMetadata + locale switch
  privacy.content.fa.tsx     PrivacyContentFa()
  privacy.content.en.tsx     PrivacyContentEn()
```

Same shape for `terms/` and `data-deletion/`. Both languages are maintained product copy
and were checked for semantic parity, factual consistency, and idiomatic English. There is
no outstanding professional-review gate in the current non-production product scope. When
a section or data flow changes, update both components; nothing enforces that they stay in
sync.

`getLocale()` is what each page orchestrator calls to choose a branch, and
it's the same safe pattern as everywhere else: it just awaits the config
`i18n.request.ts` already resolved from `next/root-params`, so it doesn't
touch a request-scoped header and doesn't cost static rendering.

`LegalDocument` (the shared shell — header, revision date, cross-nav footer)
is itself a Server Component that reads `footer.*` and `legal.updatedAt` via
`getTranslations()` directly, not through the client provider — those strings
never need to reach the browser. Its `LEGAL_UPDATED_AT` is a plain `Date`,
formatted through `getFormatter().dateTime(date, 'full')` — one instant,
rendered as `۱۳ مرداد ۱۴۰۵` under `fa` and `August 4, 2026` under `en` with no
separate date tracked per language.

## Fonts

Two typefaces, chosen per locale in `app/[locale]/layout.tsx`: Yekan Bakh for
`fa`, Inter for everything else. Latin text set in a Persian display font reads
as an afterthought, so `en` gets a font actually drawn for the Latin script.

Both `next/font` loaders are called unconditionally at module scope — required,
since font loaders can't be called conditionally — but only one is ever
*active*: the body applies a single `font-yekan` or `font-inter` utility class
based on locale, never both. `preload: false` is set on both, deliberately:
without it, Next.js would emit an eager `<link rel=preload>` for both fonts on
every page regardless of locale, which is exactly the kind of cross-locale
payload leak the performance requirement rules out. A declared-but-unused
`@font-face` is not fetched by the browser on its own — only a preload link or
matching rendered text triggers a request — so `preload: false` plus "exactly
one font utility class per render" is what keeps each locale's page from
downloading the other's font.

This was checked with a real browser trace (Playwright), not just read from
docs, after an unrelated static-rendering assumption earlier in this project
turned out to be wrong when actually measured:

```
fa (/):  4 Yekan Bakh files fetched, 0 Inter files
en (/en): 1 Inter file fetched (Latin subset), 0 Yekan files
```

If you touch the font setup, re-run that check rather than trust the build
output — `next/font`'s CSS necessarily contains both `@font-face` blocks (that
part *is* build-time, unavoidable, and fine), so eyeballing the CSS output
will not tell you whether a leak exists. Only a network trace will.

## What is still hardcoded

The scaffold is complete and the shared chrome is migrated. The remaining work
is content migration, listed here so it is not mistaken for missing plumbing:

- Public marketing copy is migrated: `/`, `/about`, and `/for-agencies` use the fa/en
  catalogs, while `src/config/brand.config.ts` retains only language-independent identity
  and contact values. The English marketing copy has completed its editorial review.
- ~1,200 lines of Persian strings across the dashboard domains, migrated
  per-domain using the pattern in `dashboard.constants.route-groups.tsx`
  (structure keeps a `labelKey`, wording moves to the catalog).
- Remaining `toLocaleString('fa-IR')` calls are concentrated in the public tour
  listing, dashboard tour management and legacy helpers in
  `libs/format/format.tour.ts`; replace them with `useFormatter()` as those
  screens are migrated. Tour-detail amounts and all tour currency labels are
  locale-aware now. The planner is done.
- ~79 physical-direction Tailwind utilities to convert to logical ones.
- Every throw site that can reach a human now carries a code. The four remaining
  uncoded throws are the webhook checks in `instagram/instagram.controller.ts`: Meta
  reads those, no person ever does, and a code would only be noise.
