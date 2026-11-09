# Task — Deliver a traveler's tour request to its agency for manual follow-up

**Written:** 2026-10-30 · **Product backlog:** E7-9 / E3-7 (`docs/product/mvp.md`)
**Depends on:** `007-lead-workspace.md`, `009-lead-follow-up.md`, and the no-Instagram
implemented availability contract in `docs/engine/e4-agency-shell.md` §2026-10 launch availability
**Source:** Founder-selected manual entry plus traveler request form, and approval of the
revised launch plan on 2026-10-30.

## 0. Working set

**Read:** both app guides; PWA design-language shared/public/dashboard contracts;
`docs/engine/e7-public-site.md` §Traveler requests; engine E2 learning-phase intake,
responsibility and erasure contracts; `docs/engine/notifications.md` event/recipient model.
Read the actual fa/en privacy and data-deletion content before changing its data promises.
**Do not read:** Meta review references, Instagram transport, AI qualification, payments,
booking, cross-agency ranking or archived scope.

**Files and precedents.**

```text
apps/core-api/src/agency-inquiry/agency-inquiry.public.controller.ts  explicitly throttled public form precedent
apps/core-api/src/agency-inquiry/dtos/agency-inquiry.dto.ts           phone/form normalization, not the domain entity
apps/core-api/src/tour/tour.public.service.ts                        getOneOrThrow and existing public eligibility
apps/core-api/src/tour/tour.visibility.ts                            agency/source/departure visibility
apps/core-api/src/lead/                                             landed internal idempotent capture/activity/erasure
apps/core-api/src/agency/agency.permissions.ts                       agency read and landed LEAD_WRITE
apps/core-api/src/agency/agency.notifier.ts                          notifyMembers accepted-recipient resolution
apps/core-api/src/notification/notification.constants.ts             typed in-app event
apps/pwa/src/app/[locale]/tours/tours.component.detail.tsx           tour identity and existing contact actions
apps/pwa/src/app/[locale]/for-agencies/                             public form/feedback precedent only
apps/pwa/src/app/[locale]/dashboard/leads/                           landed workspace/detail/follow-up
apps/pwa/src/components/clarity/clarity.hook.use-tracking.ts         optional existing funnel events
apps/pwa/src/app/[locale]/privacy/privacy.content.fa.tsx             current visitor-data statements
apps/pwa/src/app/[locale]/privacy/privacy.content.en.tsx             matching English policy
apps/pwa/src/app/[locale]/data-deletion/                             existing verified-request instructions in both languages
apps/pwa/src/messages/fa.json                                      traveler request and agency intake wording
apps/pwa/src/messages/en.json                                      matching English keys
```

**Task-specific invariants.**

- This request goes to the agency that owns the displayed tour. It is not a platform
  demo/support `AgencyInquiry`, broadcast buying request, booking or reservation.
- A pending request is not yet an agency-selected lead. Acceptance, qualification,
  responsibility and actual response are distinct facts.
- Phone/site clicks are contact intentions. They cannot create a request, lead, response
  or sale, and a supplied phone number is not a verified traveler identity.

## 1. Outcome

A traveler asks the named agency about one public tour without an account. The agency
sees that request, accepts it into exactly one follow-up matter or rejects it, and can
then contact the traveler outside the product and record its work. Ordinary phone and
source-site contact remain available.

## 2. Evidence and reason

[OBSERVED — code] Public tour detail exposes phone and source-site links, but there is
no traveler-request entity or agency-owned intake endpoint. `AgencyInquiryEntity` stores
agency demo/contact/support requests addressed to the platform and has no owning tour
relation. The founder explicitly selected both manual capture and native traveler intake.
The current privacy content says visitors are not asked for name/phone/email, so the new
form requires a matching disclosure change rather than retaining that inaccurate promise.
The lead and acceptance surfaces are not built at authoring time; no rendered-UX or
production-delivery claim is made.

## 3. Decided behavior

- On `/tours/[id]`, add "Request information about this tour" beside the existing contact
  choices. The form names the agency/tour and requires a valid phone and unchecked explicit
  consent to share the entered contact/message with that agency. Name (100 characters)
  and message (1000 characters) are optional. No login, OTP/account creation, destination/
  budget questionnaire, price lock, response-time guarantee or payment is introduced.
  Submission remains an information request when capacity is filled, unknown or stale.
- Add `POST /public/tours/:id/requests`. Resolve the current eligible tour and owning
  active agency on the server; never accept an agency ID, capacity, price or owner from
  the payload. Use existing form normalization and phone validation, locale, a random
  client request key and bounded fields. Return only an opaque receipt reference and
  recorded time, with a truthful confirmation naming the receiving agency. No public
  status lookup or customer contact/lead IDs are exposed.
- Give the public create route the existing coded throttler with the agency-inquiry
  precedent's three requests per minute per client IP. Repeating the same request key and
  payload returns the same receipt; changing its payload is a coded conflict. Store only
  the opaque receipt/key and payload fingerprint necessary for replay; do not log contact
  or message contents. No cross-request merging by phone or inferred customer identity.
- Implement a separate agency-owned traveler-request record under the lead domain with
  states `pending`, `accepted`, `rejected`; retain exact tour/agency provenance, submitted
  time, locale, consent evidence, current contact/message and optional linked lead. These
  records are not mixed into the platform inquiry queue. Do not create a lead on submit.
- Add a "Requests" tab under `/dashboard/leads` with paginated pending/accepted/rejected
  views and detail. Reads use agency-read authorization; Accept/Reject use `LEAD_WRITE`.
  Show contact, original message, source tour and submission time. A no-longer-public tour
  does not erase a legitimate received request; show its unavailable state through scoped
  agency reads. A suspended agency retains read access but cannot accept/reject.
- Accept opens the existing lead-capture controls with a suggested editable title and the
  request's supplied contact/message. On confirmation invoke the landed internal capture
  command transactionally: create one lead with `captureMethod=traveler_request`, the
  opaque request relation and factual tour/source identity; mark the request accepted and
  record the actor/time. A uniqueness constraint plus idempotent command protects concurrent
  accepts and lost-response retries. Repeated acceptance returns the existing lead.
  Never require browser navigation to copy the request into a second manual form.
- Acceptance does not record a response or auto-assign ownership. Existing explicit
  assignment is available; a later "I responded" remains staff-reported and follows the
  first-responder rule. The exact request-to-tour provenance is evidence; merely browsing
  a different tour in reference cannot change it or qualify the matter.
- Reject requires an explicit action with a short reason code (`spam`, `duplicate`,
  `not_actionable`, `other`) and optional current internal note. Keep rejected rows visible
  and allow explicit restoration to pending; do not delete them or merge a claimed
  duplicate into another person's lead. Accepted rows stay linked; closing the lead uses
  the existing follow-up lifecycle, not rejection. Record transitions and immutable times
  without copying message/contact/note bodies into the activity stream.
- Record one in-app `traveler_request_received` event per accepted agency member on first
  successful intake, linking to its scoped request detail. Notify after durable intake;
  delivery/retry failure must not lose the request or make a submit create it again.
  Use existing typed notifier and idempotent event identity; no SMS/email escalation,
  automatic customer replies or promised off-platform delivery.
- Extend identity-verified lead erasure to the request and request-derived lead/contact/
  message/notes and notification metadata. Retain only opaque replay/source claims; an
  erased request cannot be restored/accepted or replayed into readable data. No public
  erasure endpoint or analytics exposure of contact values is introduced.
- Update the fa/en privacy and data-deletion content to describe the entered callback
  details, single-agency sharing, manual handling and existing verified-removal path.
  Replace the current no-visitor-contact-data claim and link the relevant disclosure next
  to form consent. State actual storage/removal behavior, including retained opaque replay
  evidence; do not invent a retention duration, OTP verification or a deletion callback.
- Emit non-content form-open, successful-submit and phone/source-site-click events via
  the existing optional Clarity wrapper. Durable request/acceptance counts come from
  domain records. Missing analytics configuration is unavailable funnel evidence, not
  zero demand; no new analytics provider or persistent clickout subsystem is required.
- Include loading, validation, duplicate submit, failed send, stale/removed-tour race,
  successful receipt and agency intake empty/error/pending-mutation states. Keep entered
  form data on recoverable failure, reset after success and warn before discarding dirty
  work. Phone/site links never become blocked behind this form.

## 4. Scope

**In:** one complete public form → agency intake → explicit accept/reject → manual lead
journey, targeted permissions/migrations, in-app receipt notification, erasure, localized
feedback, truthful fa/en privacy/deletion copy and factual source/timing evidence for
`010-lead-learning-reports.md`.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Public traveler accounts, OTP, chat, external messaging integrations | Contact is an explicitly unverified callback detail |
| Booking, quote/price guarantees, payments, multi-agency broadcast | The request concerns information from one known agency |
| Qualification, automatic scoring/owner distribution, billing units | Staff choose and handle matters |
| Public request tracking, support arbitration or platform concierge | Agency intake is the complete first hand-off |
| Advanced funnel analytics or new provider | Existing optional analytics plus durable request evidence suffice |

## 5. Decisions and blockers

Product choices are resolved. The manual lead/follow-up command and no-Instagram
availability prerequisites must land. The scoped tour-detail read from `012` is reusable
if already landed; this task needs only factual source identity, not full reference UI.
Meta approval and an Instagram account are not dependencies.

## 6. Verification bar

- With Instagram disabled and no customer account, submit for an eligible tour and find
  exactly one pending request in its agency. A different agency cannot list/read/accept it;
  caller-supplied agency/owner/price fields cannot redirect or enrich it.
- Phone/consent validation, digit normalization, rate limits and server field bounds are
  exercised. Removed/departed/non-active-agency tours reject new submissions; filled or
  stale visible tours accept an information request with honest copy. Existing received
  requests remain readable after source removal without exposing another agency.
- Simulate repeat submit, response loss, simultaneous accepts, reject/restore and a
  persistence failure. There is one request receipt and at most one source-linked lead;
  no duplicate activity, ownership claim, notification or outward message occurs.
- Rejection is not closure of an accepted lead. Accepting does not count as responding,
  claiming responsibility, reservation, qualification or a billable unit. A recorded
  external response remains visibly staff-reported.
- At 390px/fa and 1280px/en exercise form open/cancel/validation/error/success and the
  agency pending/accept/reject/detail path with retained work, labels and keyboard focus.
  Phone and source-site actions work independently. Check relevant API requests separately.
- Erase an authorized fixture's request and derived lead; list/report/notification paths
  and stale command retries cannot recover readable data. Analytics events contain no
  phone, message, note or user-provided name; absent Clarity never breaks form submission.
- Both locales' consent link, privacy statement and deletion instructions match the form's
  actual agency-sharing/storage/removal behavior. No page still claims that the site never
  collects a visitor callback phone, and no unsupported verification/retention promise is added.
- Use isolated local fixtures for writes; no real customer contact or external send is
  needed. New request-source timestamps/state events support reports without fictional
  history reconstruction.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Public request and receipt contract differs | Engine E7 §Traveler requests |
| Acceptance/source/activity contract differs | Engine E2 learning-phase intake/measurement |
| New event/recipient behavior differs | `docs/engine/notifications.md` |
| Traveler intake becomes available or blocked | `docs/e2-state.md` launch snapshot/next work |
| Scope or launch gate changes | `docs/product/mvp.md` E7-9 / E3-7 and launch phases |
