# Task — Serve each approved partner's storefront at its own subdomain

Filename: `028-partner-storefront-subdomains.md`.

**Written:** 2026-11-27 · **Product backlog:** E10-4 (`docs/product/mvp.md` §E10)
**Depends on:** 026 (partner selection) landed. Production rollout also needs the wildcard routing and certificate from the
merged `main-tenant-subdomains` module (`SETUP.md` §Tenant subdomains); local verification does not.
**Lands in:** this repository, extraction candidate (the host-to-tenant rewrite in
`proxy.ts`) — see `AGENTS.md` §Boilerplate and derived projects
**Source:** founder decisions 2026-11-27, `docs/discovery/partner-tour-sales.md`
§Decisions of record items 2–5 and §Agency offers and partner storefronts (storefront
bullet). Brief-time decision: storefront tour pages show a Veravoy action only, without
direct agency contact links.

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/pwa/DESIGN_LANGUAGE.md` (shared foundations and public pages);
`docs/engine/localization.md` (locale precedence, crawled content);
`docs/engine/partner-sales.md`; the precedents below.
**Do not read:** crawler and extraction internals, Instagram, lead or traveler-request
internals, the Puck spike, payments docs, `docs/archive/`.

**Files and precedents.**

```text
apps/pwa/src/proxy.ts                         locale negotiation; add the storefront host class here
apps/pwa/src/i18n/i18n.util.override.ts       runtime env + module-scope cache precedent for proxy config
apps/pwa/src/config/site.config.ts            publicSiteOrigin()/absoluteSiteUrl() — config-derived origins, never Host-derived
apps/pwa/src/app/[locale]/tours/[id]/page.tsx server fetch, real 404, tourCanonicalUrl() — precedent for storefront tour page
apps/pwa/src/app/[locale]/tours/tours.component.detail.tsx   tour facts UI to reuse (contact links must be suppressible)
apps/pwa/src/app/[locale]/tours/tours.component.browser.tsx, tours.component.filters.tsx   list + filters precedent
apps/core-api/src/tour/tour.public.controller.ts, tour.public.service.ts   public listing, throttling, DTO precedent
apps/core-api/src/tour/tour.visibility.ts     publicVisibilityWhere()
apps/core-api/src/partner/                    partners (024)
apps/core-api/src/partner-selection/          selections (026); availability via listedOfferWhere() in
                                              partner-offer/partner-offer.listing.ts
```

**Task-specific invariants.**

- **Storefront host config.** The storefront parent host comes from configuration: a new
  runtime variable `STOREFRONT_PARENT_HOST`, a bare `host[:port]` such as `veravoy.com`
  or `localhost:8000` in development. It is never derived from the request. When it is
  unset, storefront routing is off.
- **Listed tours.** A storefront lists only the partner's selected offers that are
  currently listable: offer `open`, tour passes `publicVisibilityWhere()`, agency active.
  Any other tour id under a storefront answers a real 404.
- **Public data.** Public storefront responses never contain commission, earnings, the
  agency's phone or website, or the partner owner's account data.
- **Locale.** Storefront hosts negotiate locale exactly like today's unmatched hosts:
  `fa` unprefixed, `/en` prefixed, no language switcher.

## 1. Outcome

A traveler opening `{slug}.veravoy.com` sees the partner's storefront. It shows their name
and introduction and the tours they selected, filterable by departure date, origin and
price. Each tour opens a storefront tour page with the full tour facts. The page states
that the agency runs the tour and Veravoy handles booking and support, and has one action
that continues to the tour on Veravoy. Search engines are told the Veravoy tour page is the
canonical copy. In their dashboard, the partner copies their storefront address and a link
for any selected tour.

## 2. Evidence and reason

Observed: `proxy.ts` handles only locale. `site.config.ts` assumes one site origin. The
public tour page has its own 404 and canonical rules that a storefront page must keep.
`TourDetail` always renders agency contact links, which the brief-time decision excludes
from storefronts. Brief 015 (backlog) will add per-locale production hosts in the same
proxy; storefront hosts are a third host class.

## 3. Decided behavior

1. **Configuration.** Add `STOREFRONT_PARENT_HOST` to the root `.env.example` with a
   comment. Production uses `veravoy.com`.
2. **Proxy.**
   - **Storefront hosts.** Classify the request host. When it is exactly
     `<label>.<STOREFRONT_PARENT_HOST>` and `label` matches the 024 slug format:
     - run locale negotiation as today;
     - then rewrite internally to `/[locale]/s/<label><rest-of-path>`, preserving the
       query;
     - leave the browser URL unchanged.
   - **Other hosts.** On any other host, including the parent host itself, a request whose
     locale-neutral path starts with `/s/` answers 404.
   - **Lookups.** The proxy never looks up reserved or unknown slugs; the page's API call
     decides those (404).
3. **Public API** (`@Public`, throttled like public tours; extra properties stripped):
   - `GET /public/storefronts/:slug` returns `{slug, displayName, bio, channels}` for an
     `approved` partner, and 404 otherwise, including for reserved, pending, rejected or
     suspended partners.
   - `GET /public/storefronts/:slug/tours` returns listable selections in `position` order,
     in the same item shape as the public tour list.
     - Filters: `departureFrom`, `departureTo`, `originCityId`, `priceMin`, `priceMax`
       (IRT, against the tour's from-price), `limit`, `offset`.
   - `GET /public/storefronts/:slug/tours/:tourId` returns the public tour detail when the
     tour is a listable selection of that partner, and 404 otherwise. The response omits
     agency phone and website.
4. **Storefront home page** (`/[locale]/s/[slug]/page.tsx`, server-fetched, real 404):
   - a storefront layout: header with the partner name; footer with absolute links to
     Veravoy's terms, privacy and support pages on `publicSiteOrigin()`; no main-site
     navigation;
   - the partner introduction;
   - the selected-tour list with the four filters;
   - the disclosure block: "Tours are run by the agency named on each tour. Booking,
     payment and support are handled by Veravoy. {displayName} is an independent
     promoter." Final wording through the copy skill's rules.
   - canonical: the storefront's own address, built from the `publicSiteOrigin()` scheme +
     `<slug>.<STOREFRONT_PARENT_HOST>`, with `/en` for English.
5. **Storefront tour page** (`/[locale]/s/[slug]/tours/[id]/page.tsx`, server-fetched, real
   404 decided before render, like `tours/[id]`):
   - `TourDetail` gains a prop that hides the agency contact links and the request form and
     renders a single primary action, "View and book on Veravoy". The action is an absolute
     link to the Veravoy tour page.
   - The agency name and the disclosure block are shown.
   - Canonical is the Veravoy tour page. Move `tourCanonicalUrl()` to a tours-domain
     module both routes import. There are no language alternates (crawled content is
     single-language).
6. **Partner dashboard.** On `/dashboard/partner` (approved), show the storefront address
   with a copy button. On each available row of "My selection" (026), add a copy button for
   `https://<slug>.<parent>/tours/<id>`. Both are built from configuration exposed to the
   client.
7. **Rendering.** Storefront pages are not prebuilt per slug. Follow the server-fetch
   caching used by `tours/[id]`.

## 4. Scope

**In:** the proxy host class; the storefront public API and DTOs; the two storefront routes
and layout; the `TourDetail` storefront mode; the canonical helper move; dashboard copy
links; `.env.example`; `storefront` messages.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Signed partner attribution on the Veravoy action | Brief 029. Here the action is a plain link. |
| Puck layouts, theme presets, logo | Briefs 030–031. Here the layout is the fixed default. |
| Partner custom domains | Later decision. |
| Storefront sitemap entries | Not requested. Tour pages canonicalize to Veravoy. |
| Traefik and certificates | `main-tenant-subdomains` module, already merged. |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

Local: set `STOREFRONT_PARENT_HOST=localhost:8000` and browse `http://<slug>.localhost:8000`
with Playwright, which resolves `*.localhost`. Verify the API separately on
`http://localhost:4000/api/v1`.

- **Storefront home:**
  - An approved partner's storefront renders `lang="fa"`/`dir="rtl"` at `/` and
    `lang="en"` at `/en`.
  - It lists exactly the listable selections, in order.
  - Each filter narrows the list, and the API returns the same set.
- **404s:**
  - Unknown, reserved (`api`), pending and suspended slugs answer HTTP 404, checked on the
    status code, not only the content.
  - So does a tour not in the selection, and a selected tour whose offer was closed.
- **Main host:** `http://localhost:8000/s/<slug>` and `/en/s/<slug>` answer 404.
- **Storefront tour page:**
  - The rendered HTML has no agency `tel:` or website link and no request form.
  - The single action links to the Veravoy tour page.
  - `<link rel="canonical">` equals the Veravoy tour URL.
- **Public data:** the public storefront JSON contains no commission, earnings, agency
  phone or website, or owner data.
- **Rendering:** the home page and tour page render at 375px and 1280px in both locales.
- **Dashboard copy links:** the copy actions produce working URLs.
- **Regression:** `localhost:8000/tours/<id>` still shows agency contact links and the
  request form, and its canonical is unchanged.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/partner-sales.md` §Storefront hosting and pages. `docs/engine/localization.md` (URL and locale-precedence section): storefront hosts as a host class. |
| Milestone status, blocker, or next step | None. |
| Product scope, priority, or gate | None. |
