# E7 Public Site — Architecture & Decisions of Record

Scope: public tour discovery, agency entry, compliance and platform inquiries, extended
by E7-9 traveler requests in the approved 2026-10-30 no-Instagram launch. Scope/gates:
`docs/product/mvp.md`; current implementation status: `docs/e2-state.md`. The directory
and production availability boundary are built; traveler intake is not yet implemented.

## 1. Product shape: one site, two faces — **on separate entry surfaces**

monno.ir serves three audiences. **Founder decision 2026-08-04: the two faces get
their own pages, not two halves of one page.** A traveler doesn't care about post
scheduling and an agency evaluating the suite shouldn't scroll past tour cards to reach
the pitch — one page doing both weakened each. Shared navigation lets either audience
reach its own surface without mixing the two pitches in page content.

- **B2C face (`/`) — searchable tour directory.** Search and live results are
  the homepage rather than a marketing preface. Each tour is attributed to its agency
  and leads into that agency's own contact channels. `/about` carries the traveler-only
  explanation, trust rules, limitations, and FAQ without delaying the browse task. The
  approved extension adds a request for information on one tour, delivered to its agency;
  ordinary phone/source-site contact remains open.
- **B2B face (`/for-agencies`) — the agency pitch.** Opens on the repeated work caused by
  scattered tour data, then separates capabilities available today (tour management,
  public listing, traveler requests/follow-up and, as it rolls out, selling through approved partners) from future Instagram
  capabilities gated on agency demand and Meta approval. Existing publishing code is not
  advertised as released while production availability is off. It explains onboarding, the agency FAQ,
  self-service agency setup, demo request, and returning-agency login. Self-service is the
  primary action; demo and contact requests now persist through the landing form into an
  admin follow-up queue.
- **Compliance layer.** Privacy policy, working data-deletion path, terms — hard Meta App
  Review prerequisites, at stable URLs registered in the Meta app settings.

**Not in scope:** cross-agency comparison, ranking, traveler accounts, reviews, booking
or payments. Destination and departure-window search are part of the directory; the
full comparison index remains E8 and stays parked.

### Sign-in and landing

Decided 2026-12-02: one account and one `/login` for travelers, sales partners, agencies and
admins, because one person can be several of these. Only the entry, the copy and the landing
differ. The header offers one neutral "Sign in"; agencies and partners sign in from
`/for-agencies` and `/for-partners`, both in the header menu.

**Becoming an agency or a partner is a public form, not a panel page** (2026-12-04).
`/for-agencies/register` registers an agency and `/for-partners/apply` submits a partner
application. The visitor fills in the request first; sign-in or account creation is the last
step and only appears when they are signed out. A signed-in visitor just submits. The draft
lives in session storage, so a Google round trip (which returns to the form) or a reload keeps
it, and a request already submitted before signing in is sent once the session exists. An
account that already has an agency or an application is sent straight to that panel. Before
sign-in the partner slug is checked only at submit, because the availability check needs a
session.

The panel never shows a workspace the account does not hold
(`e4-agency-shell.md` §2.8): an agency route without an accepted membership goes to
`/for-agencies/register` (with `redirect` back to the page asked for, unless it was
`/dashboard`), and a partner route without an application goes to `/for-partners/apply`. This
is what keeps an agency that opens the partner page, or a partner that opens an agency page,
in the panel it actually has.

After sign-in on `/login` the first match wins:

1. a safe `redirect`;
2. the returning-agency entry (`intent=login`): `/dashboard` with an accepted membership,
   otherwise `/for-agencies/register`;
3. platform admin: `/dashboard/agencies`, with the admin role selected;
4. accepted agency membership: `/dashboard`;
5. approved sales partner: `/dashboard/partner`;
6. everyone else, including new users: `/orders`.

A page that refuses a signed-in account for its platform role sends it to the same home, by
rules 3–6.

Login copy follows the `redirect` path (traveler, partner, agency or neutral; admin pages are
neutral), and the two forms' sign-in step has its own copy. Google sign-in carries only
`redirect`, so the returning-agency intent travels as `/dashboard`, and the API keeps
`redirect` when Google sign-in fails.

Signed in, the header shows an account menu: My bookings, Profile, the panels this account
has, and sign out. Any partner application lists the partner panel, so an applicant can read
its status. The menu is navigation only; the API enforces access.

## 2. Decisions of record (founder, 2026-08-04)

- **Sold-out tours stay visible, marked `تکمیل`, sorted last. Departed tours are
  hidden.** Showing sold-out tours demonstrates the capacity-flip agencies get; showing
  departed ones would make the directory less relevant. A tour with an *unknown*
  departure date is **not** hidden — unknown is not
  "past" (Invariant 4: explicit unknown, never inferred).
- **Contact CTA is phone-first; the tour's own agency-site page and Instagram follow when
  recorded.** The website action belongs to the tour (`sourceUrl`), not to the agency's
  general website channel. Trade-off accepted knowingly: a phone call happens off-platform
  where the product sees no completed conversation. The 2026-10-30 extension adds an
  optional native request; contact clicks remain intentions rather than leads or sales.
  Neither phone contact nor native intake requires an Instagram connection.
- **Public projection is a whitelist, not the entity.** The admin `/tours` response
  returns whole entities including `raw` (untouched scraped payload), `fingerprint`,
  `externalId`, and the agency's `licenseNumber` / `notes`. None of that is public.
  `sourceUrl` is the explicit exception: it is the agency-supplied page for this tour.
  A separate public controller and DTO exist so the admin surface can never leak by
  accident — do **not** solve this by relaxing guards on `TourController`.
- **The listing is filtered by content language (2026-08-26).** `GET /public/tours` takes
  a `language` filter and returns only tours whose free text is written in it, defaulting
  to `fa` — crawled text is never translated, so a visitor browsing in one language is
  never offered a tour written in the other. `GET /public/tours/:id` is deliberately
  *not* filtered, so a shared link survives; the projection keeps `contentLanguage` for
  that one case, and the PWA sends the reader to the locale the tour is written in. It is
  a language tag about published content, not source metadata — it says nothing about
  which channel produced the tour, so it does not weaken the whitelist rule above. The
  full rule lives in `localization.md` §"Crawled content".
- **Consent gate = `AgencyStatus.ACTIVE`.** Public display of an agency's tours is a
  *different use* than the ingestion opt-in recorded on `AgencyChannelEntity`. Agency
  activation is the deliberate onboarding moment, so only `ACTIVE` agencies' tours are
  listed. Recheck the consent wording before founding agencies onboard.
- **`/tours/[id]` is server-rendered; the rest of the public site stays client-rendered
  (founder, 2026-08-28).** Organic search came into scope on 2026-08-20, superseding the
  original "SEO is an explicit MVP non-goal" clause; scope lives in `product/mvp.md`
  E7-7/E7-8. The detail route is the one page whose *answer is an HTTP status*: a tour
  URL exists only while the tour passes `publicVisibilityWhere()`, and a client fetch can
  only discover a removal after hydration, under a document that already returned `200`.
  That is a soft 404, so the existence check moved to the server and must stay ahead of
  any streaming boundary — no `loading.tsx`, no Suspense around it, or the status
  silently reverts to `200`. `TourDetail` remains a Client Component receiving
  server-fetched data, so the listing's SWR + `DataView` contract is untouched
  everywhere else.
- **A tour URL's lifecycle is the visibility rule, expressed over HTTP.** Visible →
  `200`; `candidate_removed` → still `200` (one miss is a question, §4); confirmed
  `removed` or departed → a real `404` carrying `noindex` and a localized recovery page
  that links to active tours. No redirect to `/` or to a "similar" tour: there is no
  verified replacement, and an irrelevant redirect is a soft 404. Reads are uncached
  (`cache: 'no-store'`) because a cached `200` for removed inventory is the bug this
  design exists to prevent. An API 500 or timeout is *not* a removal — it throws to the
  route's error boundary, so an outage can never tell a crawler that live tours are gone.
- **One tour, one URL, in the language it was published in.** The detail page
  answers `404` to a request in the other locale (founder, 2026-12-02; see
  `localization.md` §"Crawled content"), canonicalizes to that single URL, and publishes
  **no** `hreflang` alternate — crawled text is never translated. next-intl's global
  `alternateLinks` header is therefore stripped for tour paths in `proxy.ts`; it stays on
  for the pages this product actually writes in both languages.
- **Search-surface membership reads the same rule as the page.** `GET
  /public/tours/sitemap` returns only `{id, contentLanguage, updatedAt}` for rows passing
  `publicVisibilityWhere()`, and the root `sitemap.ts` is `force-dynamic`, so a
  confirmed-removed tour leaves the sitemap on the next request — the same moment its URL
  starts answering 404. Membership and existence are one decision, never two that can
  drift. `lastModified` is the stored update time, never `new Date()`.
- **Indexability is decided per page, never in `robots.txt`.** `/login` and every
  `/dashboard/**` route carry `noindex, nofollow` from the dashboard segment layout and the
  login page; `robots.ts` advertises the sitemap and allows crawling, and deliberately
  disallows nothing. A `Disallow` only stops *crawling*, so a panel URL picked up from an
  inbound link can still be indexed — and the crawler is then forbidden from reading the
  directive that would have kept it out. The dashboard layout also sets `alternates:
  { canonical: null }`: metadata merges down, so without it every panel route would inherit
  the root layout's homepage canonical and claim to be a duplicate of `/`. Every indexable
  route — `/`, `/about`, `/for-agencies`, the three legal pages, `/tours/[id]` — sets its own
  canonical for the same reason.
- **The public origin is configuration, never a request header.** `PUBLIC_SITE_URL`
  (runtime, not `NEXT_PUBLIC_*`) backs every absolute crawler-facing URL through
  `src/config/site.config.ts`. A canonical built from `Host` is whatever the last proxy
  claimed it was. Unset in production it throws rather than publishing localhost URLs;
  outside production it falls back to the devcontainer origin. Keeping every consumer
  behind that one function is what makes the parked multi-domain routing brief a
  contained change.
- **Seed data for building; real tours before launch.** The DB is empty (0 tours, 0
  agencies as of 2026-08-04), so a realistic dev seed unblocks frontend work.
  ⚠️ **Launch gate: seeded tours must never be what a Meta reviewer or a prospective
  agency sees.** Real tours (crawled from a consented site, or entered manually through
  the panel) must replace the seed before the stage-1 screencast and before the site is
  linked from the Meta app settings.
- **Demo, contact and support share one small inquiry model.** The public form asks only
  for the request kind, agency name, contact name, Iranian mobile, locale, and an optional
  message. It states that the number will be used to answer that request. Operators work
  an oldest-first, admin-only inbox with reversible `new → contacted → closed` states and
  one internal note. There is no deletion, assignment, notification automation, response
  time promise, or CRM abstraction at founding-agency scale.
- **A signed-in member enters the same pipeline through a second door.** `support` is a
  third kind, posted to an authenticated `POST /agency-inquiries/support` rather than
  through the public route, because identity sent through an anonymous door is only a
  claim. On that route `agencyName` and `contactName` are derived from the session and
  refused in the body; `phone` stays editable, since it is the number the member is
  choosing for the callback rather than an assertion about who they are. `message` is
  required there — a support row with nothing in it is not actionable — and the kind
  carries its own badge tone so an existing customer's fault is never worked as a lead.
  The public door's accepted kinds are pinned to `demo` and `contact` so that adding a
  panel-only kind never widens what an anonymous caller can badge itself as.
- **The support route requires no capability, by design.** That keeps it outside
  `AgencySuspensionGuard` and `AgencyPermissionsGuard`, so a suspended agency — whose
  refusal message tells the reader to contact support — and a member who has not created
  an agency yet can both still reach it. The handler therefore tolerates a null agency
  context and falls back to the caller's own name, or their phone, as the row's label.

## 3. Surfaces

| Route | Job | Content |
|---|---|---|
| `/` | The shop window and traveler entry point | Tour cards: destination, dates, nights, price range, agency, «تکمیل» when full. Filters: destination and departure window. Pagination. |
| `/tours/[id]` | The decision page | Full tour data, hotel-option (variant) table with stars / room basis / per-option price and availability, services, freshness stamp, agency card + phone-first contact actions, followed by the tour's own agency-site page and Instagram when recorded. |
| `/about` | Traveler explanation | How the directory works, evidence-bounded trust principles, limits before payment, traveler FAQ, and a return to search. |
| `/for-agencies` | Agency landing (B2B) | Open, compact hero + self-service setup as the primary CTA, state-labelled current capabilities (tour listing; selling through approved partners, labelled as rolling out until partner selection and checkout land), onboarding steps, focused agency FAQ, persisted demo/contact form, and returning-agency login. The unavailable Instagram bundle carries one feature-interest link to `/dashboard/features/instagram`: an existing member lands there, and anyone else goes through the normal login/agency-setup path and returns. There is no anonymous waitlist (E4-13). Server component with localized metadata and a route-scoped client catalog for the form. |
| `/for-partners` | Public entry to the tour sales partner program | Localized, shareable page linked from the public header and footer and listed in the sitemap. Explains who can apply, application review, and agency-set commission on completed sales. "Apply" opens `/for-partners/apply` (application first, sign-in last; §Sign-in and landing); "check status" opens `/dashboard/partner`, which sends an account without an application back to the form. |
| `/profile` | A signed-in person's own profile | Name, picture and sign-in phone in the public shell, `noindex`. The account menu links here for everyone, so a traveler never enters the panel. The panel's `/dashboard/profile` renders the same form (`src/components/profile/`). |
| `/dashboard/inquiries` | Admin follow-up inbox | Filter by new/contacted/closed/all, call the submitted number, read the request, keep one internal note, and move the request through reversible follow-up states. Carries public demo/contact requests and panel-raised `support` requests in one oldest-first list, separated by the kind badge's tone rather than by a filter axis. |
| `/privacy`, `/terms`, `/data-deletion` | Compliance | Stable URLs shared by the public footer, with `/terms` also linked from booking checkout and the data deletion instructions available for Meta review. Shared shell in `src/components/legal/`. |

**Rendering invariant (same rule as the DM agent, third home):** a null price renders as
`نامشخص` / `برای قیمت تماس بگیرید` — never a guessed number, never a placeholder zero.
Capacity is stated in two cases only, and a tour still on sale carries no label, because
"available" would be a claim nobody made:

- **Full is «تکمیل» / "Sold out"**, the one word for it in public and dashboard copy, on a
  tour, a date or a hotel option.
- **Few seats left** («N صندلی باقی مانده») shows on a date only when the agency entered a
  count and 1 to 5 are left, in neutral text without urgency. Above that the form says only
  that the party does not fit; the number is not told.

The dashboard list already implements the null-price rule
(`apps/pwa/src/app/[locale]/dashboard/tours/tours.component.list.tsx`); its price-range, locale-aware
date formatters move to `src/libs/format/` now that two domains
render tours.

## 4. Backend build surface

New public read surface in `src/tour/`, alongside (never replacing) the admin one:

- **`tour.public.controller.ts`** — unauthenticated `GET /public/tours` (filters +
  pagination) and `GET /public/tours/:id`. No `JwtAuthGuard`, no `RolesGuard`.
- **`dtos/public-tour.dto.ts`** — the whitelist. Exposes: id, title, destination, origin,
  nights, departure/return (ISO + raw), price range + currency + basis, `soldOut`,
  images, services, active variants (hotel, stars, room basis, price, `soldOut`), upcoming
  departures (`tour-variants-and-pricing.md` §11), the tour's own agency-site `sourceUrl`, and an agency block of
  **name + public contact** (phone plus the Instagram handle from
  `AgencyChannelEntity.address`). Never exposes: `raw`,
  `fingerprint`, `externalId`, `sourceChannel`, `licenseNumber`, `notes`,
  internal ids of channels/targets.
- **Visibility rules, in the service, in one place:** agency `ACTIVE`; tour still present
  at its source — `sourceStatus` in `active` **or** `candidate_removed`;
  `departureDate` null **or** in the future. Ordering: sold-out tours last,
  then departure date ascending with unknown-date tours last.
- **A tour missing from one complete crawl stays on the site.** `candidate_removed` is a
  question, not an answer, and hiding live inventory on a single miss costs the agency real
  bookings; only the confirmed `removed` state (a second consecutive complete miss, see
  `e1-extraction-engine.md` §4) leaves the list and 404s by id. Query and per-tour
  predicate both live in `tour.visibility.ts` and share one `SOURCE_PRESENT_STATUSES`.
- **Throttle:** `ThrottlerModule` is registered in `app.module.ts` but **no global
  `APP_GUARD` is wired**. The public read endpoints (`/public/tours` and
  `/public/storefronts`) are **not throttled for now** (founder, 2026-11-28): the
  throttler keys on the request IP, the API does not trust the reverse proxy's client
  address, and the PWA's server-side reads all come from one address, so a per-IP limit
  was effectively one limit shared by every visitor. Reinstate it with proxy-aware client
  IPs. Write endpoints (traveler requests, agency inquiries, OTP) keep their own limits.

Agency inquiry capture lives in `src/agency-inquiry/` rather than relaxing an existing
admin controller:

- unauthenticated, explicitly throttled `POST /agency-inquiries` validates and persists
  the minimal public fields, normalizing Persian/Arabic digits before checking the mobile;
- admin-only `GET /agency-inquiries?status=` and `PATCH /agency-inquiries/:id` expose the
  queue and record the latest status, internal note, operator, and change time;
- the public response returns only id, initial status, and creation time. Internal notes
  and operator identity never cross that boundary.

## 5. Frontend build surface

The public tour domain lives in `apps/pwa/src/app/[locale]/tours/`, using standard
conventions (`tours.types.ts`, `tours.api.ts` with SWR helpers,
`tours.component.*.tsx`). Its browser component is rendered by `/`; `/tours/[id]`
retains stable detail URLs. Async states render through `DataView`.

- Hotlinked agency images can be missing or blocked — every card needs a placeholder
  fallback (`next.config.ts` already allows all image domains).
- The public domain's types mirror the **public DTO**, not the admin `Tour` type — they
  are deliberately different shapes and must not be shared.
- The agency inquiry form is local to `/for-agencies`; its nested layout adds only the
  `agencyLanding` catalog to the root client namespaces. The admin inbox lives under
  `/dashboard/inquiries`, consumes the dashboard catalog, and follows the shared SWR +
  `DataView` async-state contract.

## 6. Build order

1. ✅ **Public endpoint + projection DTO + visibility rules + throttle.**
   `src/tour/tour.public.controller.ts` (`GET /api/v1/public/tours`, `/:id`),
   `tour.public.service.ts`, `dtos/public-tour.dto.ts`. Verified against seeded rows:
   departed / removed / non-ACTIVE-agency tours are absent from the list *and* 404 by
   id, while a tour missing from a single complete crawl stays in both; sold-out tours
   sort last; no internal field appears in the payload.
2. ✅ **`/` listing and `/tours/[id]` detail.** `apps/pwa/src/app/[locale]/tours/`; shared
   rendering rules extracted to `src/libs/format/format.tour.ts`. Reachable from the
   public navbar.
3. ✅ **Public entry points match each audience's job.** `/` is the searchable traveler
   directory, `/about` explains its trust model to travelers, and `/for-agencies` is the
   B2B pitch (§1). Public, tour, About, and agency-landing copy and metadata are localized
   in `fa.json` and `en.json`; `brand.config.ts` retains only language-independent identity
   and contact values. The FAQ accordion is shared via
   `src/components/marketing/marketing.component.faq.tsx`.
4. ✅ **Agency inquiry capture.** Demo/contact CTAs lead to one persisted form; the
   admin-only queue records follow-up without introducing a CRM.
5. ✅ **E7-5 compliance pages** at stable URLs: `/privacy`, `/terms`, `/data-deletion`,
   shared shell in `src/components/legal/`, linked from the footer and from each other.
   Both languages cover the online booking and payment flow, including the same
   cancellation table travelers see in checkout. The public footer displays the
   support phone, email, business address and official eNamad verification link.
6. ✅ **Tour URLs follow live inventory (E7-7 lifecycle half / E7-8).** Server-rendered
   `/tours/[id]` with route metadata and a true localized 404, the slim
   `/public/tours/sitemap` feed, `sitemap.ts`, `robots.ts`, and the `PUBLIC_SITE_URL`
   origin contract. Current E7-7 scope/status is in `product/mvp.md`; the remaining
   structured-data increment must use verifiable facts only.
7. Replace throwaway dev rows with real tours (launch gate, §2).

### Before this goes in front of a Meta reviewer

- **Contact addresses in `brand.config.ts`** use `support@monno.ir` and
  `privacy@monno.ir`. They are referenced from the legal pages and a reviewer will test
  them — confirm that both resolve to working mailboxes.
- **The public brand system is defined.** The approved light, compact visual language,
  primary `#FF3853`, contrast roles, and reusable composition rules live in
  `apps/pwa/DESIGN_LANGUAGE.md`.
- **Data deletion uses the existing instructions URL and internal verified-request
  handling.** Do not claim a callback exists. Conversation removal evidence lives in
  the E2 engine; new traveler-request/lead records must join that handling when built.
- **Copy ownership is split deliberately.** Shared chrome and all public marketing UI copy
  live in the fa/en message catalogs. `brand.config.ts` retains identity and contact
  placeholders; legal pages also read its contact values.
- ⚠️ **Reviewer test credentials are a founder-owned, non-dev item.** Panel auth is
  SMS-OTP, so submitting working credentials to Meta needs an operational answer (how the
  reviewer receives a code). Like Business Verification, this runs outside the build —
  **agents should not implement an auth bypass for it.**

### Design notes worth keeping (from building step 2)

- **Search is the homepage, not a marketing hand-off.** The visitor can filter live
  inventory immediately; explanatory material belongs on `/about`. The unreleased
  `/tours` listing route was removed rather than redirected.
- **Claims follow recorded evidence.** The UI does not call a tour "available" or its
  capacity confirmed, call static destination choices popular,
  label departure-ordered rows latest, or guarantee that agency-provided prices are
  current.
- **Sold-out is a visual state, not a filter.** Sold-out tours greyscale their photo, mute
  their price, swap the CTA to "مشاهده جزئیات تور", and sort last — visible proof the
  data is live without spending the traveler's attention.
- **The stated date is the next one still open.** The card, the tour facts and the page
  metadata lead with the first open date and count only the other open ones; with none open,
  the next date. Full dates and hotels stay listed on the tour page, and in the booking form
  they are shown but cannot be chosen, so a traveler learns what is full before starting.
- **A full tour still has a next step.** "Ask the agency" replaces "Book", followed by the
  other tours to the same destination, or all tours when no other open one goes there. A
  storefront has no agency contact, so it leads to the storefront's other tours.
- **Seats are promised only against a count.** A date without an entered count has no limit
  to hold them against, so the booking form says the agency confirms the seats after payment.
- **Unknowns are designed, not blank.** A null price renders as
  "قیمت نامشخص / برای اطلاع از قیمت تماس بگیرید"; a null date as "تاریخ نامشخص". They
  read as deliberate, which is the difference between honest and broken.
- **`hotelName` null ≠ unknown hotel.** It is denormalized only for single-option tours,
  so on a multi-option tour the detail page shows "۳ گزینه" — labelling it "نامشخص"
  would contradict the hotel list directly below it.
- **Dates are human** ("۱۴ تا ۲۰ شهریور"), not `۱۴۰۵/۶/۱۴`; the detail view carries the
  year, cards don't.
- **Currency display is shared and locale-aware.** IRT uses the global Toman label
  because it is not an ISO 4217 code; standard codes such as IRR, USD, EUR and AED use
  `Intl.DisplayNames`, while an unknown code remains visible rather than being guessed.
- **Visual rules live elsewhere.** The homepage and tour detail layouts, with the reasons
  behind them, are in `apps/pwa/DESIGN_LANGUAGE.md` §"Public visual style" and §"Lessons
  from the monno redesign".
- **Images fail often** (hotlinked from agency sites), so the fallback is a designed
  gradient keyed to the destination, never a broken-image icon.

## 7. Risks & open questions

- **Empty shop window.** The listing's whole premise is real, current content; it is only
  as convincing as the tour data behind it. Seeding is a build aid, not an answer —
  see the launch gate in §2.
- **Freshness is the credibility risk.** A sold-out tour shown as available breaks the
  exact promise the product is built on. The capacity flip must be reflected on the
  public listing, and the freshness stamp makes staleness visible rather than hidden.
  Since E1-16, a crawled tour past its reconfirmation deadline, or with none, shows
  "Confirm with agency" and its last observation
  (`e1-extraction-engine.md` §Source coverage and tour freshness).
- **Consent wording** for public display is assumed-covered by agency activation; confirm
  in the agency agreement before founding agencies onboard (§2).
- **Open:** whether the phone-first CTA should flip to Instagram-first once the
  engagement agent is live — revisit with phase-0b data.

## Traveler requests (approved 2026-10-30)

E7-9 and E3-7 connect discovery to manual agency work. This is new scope, not a reuse
of the platform's `AgencyInquiry` entity or proof that the current public site captures
traveler leads. Implemented 2026-11-11; see §Traveler request implementation.

### Traveler flow and routing

On one currently public tour, offer "Request information about this tour" and name its
agency. Require a callback phone and explicit unchecked consent to share entered details
with that agency; name/message are optional. There is no traveler account, OTP signup,
booking/payment, required trip questionnaire, capacity guarantee or promised response time.
An ordinary contact link remains usable without submitting this form.

Resolve eligibility and target agency from the tour on the server. A new submission for
a departed/removed tour or inactive agency is refused without losing entered work;
sold-out and stale tours can receive an honestly labelled information
request. Never broadcast it to other agencies or trust a submitted target agency/price.
Use bounded fields, existing form/phone normalization, coded public throttling and an
idempotent client key. Return only an opaque receipt and recorded time; no public request
lookup, customer values or internal lead IDs. A supplied phone is unverified contact data.
The consent control links to the actual fa/en privacy disclosure. Those policies and
deletion instructions must describe callback-data collection, single-agency sharing and
verified removal when this form lands; the old no-visitor-contact-data promise cannot
remain. Describe real behavior without inventing retention periods or identity verification.

### Agency intake and meaning

Store a separate agency-owned request with `pending`, `accepted`, `rejected` states,
factual source tour/agency/time and consent evidence. It appears in the lead workspace's
Requests tab, readable with agency-read permission. Accept/reject use `LEAD_WRITE`;
suspension preserves reads and prevents writes. Existing requests remain readable if
their tour later leaves public inventory, with an unavailable-tour state when necessary.

Staff explicitly accept through the internal idempotent lead-capture command. In one
transaction, link at most one lead, set `captureMethod=traveler_request`, and preserve
request/tour provenance and actor/time. A retry or competing employee cannot create a
second lead. Acceptance does not respond, assign responsibility, qualify, reserve or
create billing usage. Explicit assignment and later staff-reported contact remain separate.
Inspecting another tour in reference never rewrites the source relation.

Reject uses a reason (`spam`, `duplicate`, `not_actionable`, `other`) and optional current
internal note; restore to pending is explicit. Accepted requests retain their lead link;
lead close/reopen is the existing follow-up lifecycle. No phone-based identity merging or
cross-agency access. Typed transition history excludes copies of contact/message/note text.

On first intake, accepted agency members receive one typed in-app notification linking
to the request. The domain record is authoritative even if notification delivery fails;
no email/SMS escalation or automatic customer reply is promised. Notification audience
and delivery rules are owned by `notifications.md`. Verified-request erasure clears
readable request/derived-lead data and notification metadata, retains only needed opaque
replay evidence and prevents erased requests from being reaccepted or restored.

### Traveler request implementation (2026-11-11)

Code: `apps/core-api/src/lead/traveler-request.*`; PWA `tours.component.request-form.tsx`
and `/dashboard/leads/requests`.

- **Public API.** `POST /public/tours/:id/requests` accepts `requestKey`, `phone`, optional
  `name` (100) and `message` (1000), `consent: true` and `locale`. It is throttled to three a
  minute per client; extra properties are stripped. Eligibility is `publicVisibilityWhere()`:
  departed, source-removed or non-active-agency tours answer `traveler_request.tour_unavailable`.
  The answer is `{receipt, submittedAt, agencyName}` only. A repeated key is checked before
  eligibility, so a lost response still gets its receipt: the same payload hash returns the
  same receipt, and a different one is `traveler_request.key_conflict`.
- **Record.** `TravelerRequestEntity` holds a nullable tour plus a title snapshot (an admin
  tour delete sets the tour to null), contact fields, locale, `consentAt`, status, reject
  reason/note, the last decider and a unique `lead`. `TravelerRequestTransitionEntity` is
  append-only: `received` (no actor), `accepted`, `rejected` (reason), `restored`. Correcting
  the reason or note of a rejected request is not a new transition.
- **Agency API.** `lead-requests`: list (`status`, limit/offset, per-status `counts`) and
  detail need agency read; `accept`, `reject` and `restore` need `LEAD_WRITE` and are refused
  while suspended. The tour shows `publiclyListed` for the current state.
- **Acceptance.** The request row is locked, and the lead is built inside the same
  transaction through `LeadService.buildLead` with `captureMethod=traveler_request`. An
  accepted request returns its existing lead to every later accept, whatever key it uses. A
  rejected request must be restored first; an accepted one cannot be rejected or restored.
  A spent request key or a failed flush rolls back both lead and decision. The form starts
  from the traveler's contact and message; every field is editable.
- **Notification.** After commit, on first intake only, every accepted member gets
  `traveler_request_received` with `{travelerRequestId, tourTitle}`. The notifier swallows
  delivery failures.
- **Erasure.** `LeadDataRemovalService.eraseTravelerRequest` (no route) clears contact,
  message, note and payload hash and stamps `erasedAt`, then erases the linked lead. Matching
  notifications keep only `{travelerRequestId, erased}`. `eraseLead` also erases its source
  request. Erased requests leave every read and command; a replayed submit returns only the
  bare receipt and creates nothing.
- **Analytics.** Optional Clarity events `tour_request_form_open`, `tour_request_submitted`,
  `tour_contact_phone_click` and `tour_contact_site_click` carry no form content.

### Evidence and availability

Keep submitted/pending/accepted/rejected requests, accepted leads and manual lead capture
separate in reports. Optional form/phone/site events use the existing Clarity wrapper,
with no user-provided contact/message in event payloads. If analytics is unavailable,
funnel evidence is unavailable, not zero. No contact click proves a request, conversation,
qualification or sale. Production availability must not depend on Instagram; the public
and agency launch pitch follows the actual released capabilities from the E4 contract.
