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

## Legal pages

`/privacy`, `/terms`, `/data-deletion` are translated. Each page is a thin
orchestrator that picks between two content components based on `getLocale()`:

```
src/app/[locale]/privacy/
  page.tsx                   orchestrator — generateMetadata + locale switch
  privacy.content.fa.tsx     PrivacyContentFa() — the reviewed source
  privacy.content.en.tsx     PrivacyContentEn() — AI-translated, pending review
```

Same shape for `terms/` and `data-deletion/`. Persian is the source of truth;
each English file says so in its header comment and names the Persian file it
tracks. **The English content has not been legally reviewed** — it exists so
review has something concrete to start from, not because it's ready to ship
as-is. When a section changes in one language, update the other; nothing
enforces that they stay in sync.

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

- `src/config/brand.config.ts` — ~17 KB of Persian marketing copy for `/` and
  `/for-agencies`. Split it: identity (name, contact, emails) stays, since it is
  language-independent; the copy moves to a `landing` / `agencyLanding`
  namespace in the catalogs. This one needs a real translator, not a developer.
- the legal pages have English content (see "Legal pages" above), but it is
  AI-translated and **not legally reviewed** — get it in front of counsel
  before the `/en` site goes live, not just before launch generally.
- ~1,200 lines of Persian strings across the dashboard domains, migrated
  per-domain using the pattern in `dashboard.constants.route-groups.tsx`
  (structure keeps a `labelKey`, wording moves to the catalog).
- Remaining `toLocaleString('fa-IR')` calls are concentrated in the public tour
  listing, dashboard tour management and legacy helpers in
  `libs/format/format.tour.ts`; replace them with `useFormatter()` as those
  screens are migrated. Tour-detail amounts and all tour currency labels are
  locale-aware now. The planner is done.
- ~79 physical-direction Tailwind utilities to convert to logical ones.
