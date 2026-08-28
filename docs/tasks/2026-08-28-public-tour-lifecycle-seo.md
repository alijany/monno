# Task — Make public tour URLs follow live inventory

**Written:** 2026-08-28 · **Product backlog:** E7-7 / E7-8 in `docs/product/mvp.md`
**Depends on:** `2026-08-28-crawled-tour-lifecycle.md` landed
**Source:** Founder instruction on 2026-08-28 to include SEO in crawled-tour removal

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`; `apps/pwa/AGENTS.md`; `.claude/skills/seo/SKILL.md`;
`docs/engine/e7-public-site.md` §§2–5; `docs/engine/localization.md` URL and crawled-content
sections; the landed lifecycle contract; the installed Next.js `sitemap.md`, `not-found.md`
and `generate-metadata.md`; and the files below. **Do not read:** authenticated dashboard,
admin crawler UI, destination/programmatic landing ideas, unrelated legal/marketing copy,
Instagram, or `docs/archive/`.

**Files and precedents.**

```text
apps/core-api/src/tour/tour.visibility.ts
apps/core-api/src/tour/tour.public.service.ts
apps/core-api/src/tour/tour.public.controller.ts
apps/core-api/src/tour/dtos/public-tour.dto.ts
  authoritative public eligibility and whitelist projection
apps/pwa/src/app/[locale]/tours/[id]/page.tsx
  current client detail and soft-404-shaped unavailable UI
apps/pwa/src/app/[locale]/tours/tours.component.detail.tsx
  complete visible decision content to preserve
apps/pwa/src/i18n/i18n.util.override.ts
  `INTERNAL_API_URL` server-to-server fetch precedent
apps/pwa/src/app/[locale]/layout.tsx
apps/pwa/src/app/[locale]/about/page.tsx
  locale URL and metadata conventions
apps/pwa/src/app/[locale]/tours/layout.tsx
  route-scoped tour messages
apps/pwa/constants.ts
apps/pwa/.env.example
  API and public-origin configuration surfaces
```

**Task-specific invariants.**

- A tour URL exists publicly only while the same shared visibility rule includes it.
  Candidate-removed remains live during grace; confirmed removed and departed return a real
  HTTP 404. Sold-out and unknown-date tours remain indexable.
- Crawled free text is not translated. A tour has one canonical content-locale URL, not
  two alleged fa/en equivalents; do not emit `hreflang` alternates for content that does
  not exist in the other language.
- Sitemap membership and detail existence read the public whitelist, never the admin entity
  or an agency-authenticated endpoint.
- Every metadata/structured claim comes from visible public DTO facts. No ratings, reviews,
  popularity, address, price, availability or freshness claim is invented.

## 1. Outcome

Search engines and travelers receive the same answer as live inventory: a visible tour has
one crawlable canonical detail page with useful initial HTML, while a confirmed removed or
departed tour leaves internal links and the sitemap and returns a true 404 with a useful
localized recovery page. A stale client-rendered 200 can no longer keep unavailable inventory
looking indexable.

## 2. Evidence and reason

**[OBSERVED]** `/tours/[id]` is a client component that discovers API 404 after hydration
and renders an unavailable message under the original document response. The deterministic
SEO inventory reports inherited homepage metadata and no sitemap/robots metadata routes.

**[OBSERVED]** the public detail API already applies the shared eligibility rule and returns
404 for a removed/departed/non-active-agency tour. The missing link is server rendering and
search-surface propagation.

**[EVIDENCE-BACKED]** current Google Search Central guidance says a removed page with no
replacement should return a true 404/410 rather than a soft-404 200, and sitemaps should
contain the canonical URLs intended for search. Next.js `notFound()` can produce a real 404
only when existence is resolved before streaming; the current client fetch cannot do so.

## 3. Decided behavior

1. Convert `/[locale]/tours/[id]/page.tsx` to a Server Component that fetches the public DTO
   through the existing `INTERNAL_API_URL` server-origin precedent. Do not put the existence
   check behind a streaming/Suspense boundary. Use uncached/current inventory reads so a
   confirmed removal cannot keep serving a cached 200.
2. On public API 404, call `notFound()` and render the existing localized unavailable
   explanation and active-tour link from a route-local `not-found.tsx`. Other upstream
   failures remain genuine error states; do not mislabel a 500/timeout as missing.
3. Preserve `TourDetail` as the rendered decision UI, passing it server-fetched serialized
   data; keep its necessary client interactions in the existing client component. The tour's
   H1, destination/date/price/agency context and crawlable contact/source links must be in
   initial HTML.
4. Resolve a locale mismatch on the server before page rendering: redirect a non-content
   locale request to the tour's single content-locale URL. The canonical points only to that
   URL; do not publish a reciprocal language alternate for untranslated tour content.
5. Add route-level dynamic metadata from public facts: a useful localized title/description,
   self-canonical content-locale URL, Open Graph URL/title/description and the first valid
   tour image when present. Missing fields produce honest generic wording, not inferred
   destination, price or dates.
6. Add a narrow unauthenticated public sitemap feed that returns only `{id,
   contentLanguage, updatedAt}` for rows passing `publicVisibilityWhere()`. Register its
   static route before `:id`; do not expose admin/source/crawler fields or reuse the full
   card projection for an index feed.
7. Add a root dynamic `sitemap.ts` whose tour entries come only from that feed. Each tour is
   emitted once at its content-locale canonical URL and uses the stored update time as
   `lastModified`; confirmed removed/departed rows disappear on the next sitemap request.
   Include existing canonical public static pages and their real fa/en alternates, but no
   dashboard, login, query-filter URL, speculative destination page or unavailable tour.
8. Add/centralize an explicit absolute public-site origin configuration for metadata and
   sitemap output. It must be documented in PWA/root environment examples and production
   builds must not silently fall back to localhost or a request-controlled Host header.
   Keep this single-domain contract isolated so the parked localized-domain-routing brief
   can replace it deliberately later.
9. Add `robots.ts` only to advertise the absolute sitemap and default public crawling; do
   not use robots disallow as a substitute for the separate private-route `noindex` work.
10. Do not redirect a removed tour to `/` or a vaguely similar tour. There is no verified
    replacement URL; serve the useful real 404.

## 4. Scope

**In:**

- Server-rendered tour detail, true localized 404, content-locale redirect, route metadata,
  crawlable initial content and focused fa/en behavior.
- Slim public sitemap feed, live canonical sitemap membership, sitemap discovery and public
  origin configuration.
- Public API/PWA type updates, Next.js build verification and SEO inventory/runtime checks.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Destination/date/agency landing pages | E8 remains parked and source uniqueness/demand is unproven. |
| Ratings, reviews, FAQ markup or guaranteed rich results | No supporting product data or eligibility claim exists. |
| Full E7-7 private-route `noindex` and legal-page metadata sweep | Important but independent of tour inventory lifecycle. |
| Search Console submission or removals requests | Requires production property access and remains an operational step. |
| Redirecting removed tours to another tour/home | No exact replacement exists; an irrelevant redirect risks a soft 404. |
| Multi-domain locale routing | Owned by the parked `2026-08-21-localized-domain-routing.md`; this task records a true collision. |

## 5. Decisions and blockers

None — this brief is decision-complete once its lifecycle dependency has landed. The
founder instruction to include SEO resolves the E7-8 rendering question for tour details in
favor of server rendering because a client-only existence check cannot produce the required
HTTP lifecycle.

## 6. Verification bar

- `pnpm --filter core-api lint`, `pnpm --filter pwa lint` and `pnpm --filter pwa build`
  pass; emitted build artifacts are inspected rather than relying only on the summary.
- `node .claude/skills/seo/scripts/inspect-seo.mjs` no longer reports inherited homepage
  metadata for `/tours/[id]` or a missing sitemap/robots source. Any unrelated pre-existing
  leads are reported, not silently expanded into this task.
- Through nginx, a visible Persian tour returns 200 at `/tours/:id`, an English tour returns
  200 at `/en/tours/:id`, and initial HTML contains the route title, self-canonical, H1,
  core tour/agency context and crawlable links. The wrong locale redirects to the single
  content-locale URL without a duplicate canonical.
- A candidate-removed tour remains 200 and present in the sitemap. After confirmed removal,
  both locale URL variants return a true HTTP 404 with `noindex`, the localized recovery UI
  links to active tours, and the id is absent from `/sitemap.xml`.
- A departed tour behaves like confirmed removal; a sold-out and an unknown-date tour remain
  200 and in the sitemap.
- `/sitemap.xml` contains absolute canonical URLs, actual stored `lastModified` values and
  no dashboard/login/filter/unavailable URLs. Tour entries do not claim an untranslated
  locale alternate.
- A simulated public API 500/timeout produces the route's error behavior, not a 404 and not
  a sitemap entry fabricated from stale or admin data.
- Metadata and any JSON output contain no internal ids beyond the public tour id, raw crawl
  fields, source identity, target/job data, or unsupported claims.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/e7-public-site.md` client/server rendering decision, tour URL lifecycle, canonical locale and sitemap contract; `docs/engine/localization.md` only for the single-content-locale URL rule if clarification is needed. |
| Milestone status, blocker, or next step | None. |
| Product scope, priority, or gate | `docs/product/mvp.md` E7-7/E7-8 and §8 — close the tour-detail rendering question when the acceptance bar lands. |
