# Task — Make tour visibility the dashboard's primary agency outcome

**Written:** 2026-08-28 · **Product backlog:** E4-4 in `docs/product/mvp.md`
**Depends on:** `2026-08-28-agency-tour-overview-api.md` landed
**Source:** Founder-approved dashboard/crawl-insight review on 2026-08-28

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/pwa/AGENTS.md`; `apps/pwa/DESIGN_LANGUAGE.md` shared foundations and
dashboard sections; `docs/engine/e4-agency-shell.md` §§2.3, 2.4 and 2.7; the landed overview
API contract; and the frontend files named below. **Do not read:** admin crawler UI,
public-tour SEO/rendering, backend implementation beyond the overview DTO, planner compose
internals, future inbox/agent work, or `docs/archive/`.

**Files and precedents.**

```text
apps/pwa/src/app/[locale]/dashboard/page.tsx
  current front-door hierarchy, setup, planner and website states
apps/pwa/src/components/dashboard/dashboard.component.setup-checklist.tsx
  collapsible setup behavior and action emphasis
apps/pwa/src/app/[locale]/dashboard/agency/agency.api.ts
apps/pwa/src/app/[locale]/dashboard/my-tours/my-tours.api.ts
  agency-scoped SWR and independent domain fetch precedents
apps/pwa/src/app/[locale]/dashboard/agency/website/website.types.ts
  shared website state/tone mapping
apps/pwa/src/app/[locale]/dashboard/agency/website/website.component.card.tsx
  last-crawl/count presentation and website actions to preserve
apps/pwa/src/app/[locale]/dashboard/my-tours/page.tsx
  destination, permission and add/manage-tour actions
apps/pwa/src/messages/fa.json
apps/pwa/src/messages/en.json
  `dashboard.home`, `dashboard.websiteStates` and `dashboard.myTours` terminology
```

**Task-specific invariants.**

- Tour listing works without Instagram and manual entry works without a website. The home
  hierarchy and copy must not imply either connection gates the other.
- The overview's public/ready/sync counts are server-owned facts. The client does not derive
  them from loaded list rows or relabel failed sync as healthy.
- One dominant action exists on the page. Once an agency exists, tour management owns it;
  setup, website and planner actions are secondary.
- A failure loading overview data does not replace the agency header, setup or Instagram
  state with a page-wide error.

## 1. Outcome

An agency opening the dashboard immediately sees whether its tours are visible to travelers,
how many need attention, what the latest website reading changed, and the next action for
adding or managing tours. Instagram publishing remains reachable without occupying the
space or hierarchy of the product's public-listing outcome.

## 2. Evidence and reason

**[OBSERVED]** the dashboard source explicitly defines its questions as agency identity,
Instagram connection and next action; `NextUpCard` gives equal prime space to the planner
and an unavailable future inbox. No tour count, public visibility state or `/my-tours` CTA
appears in the page content.

**[OBSERVED]** the separate website card explains ingestion setup but not the outcome: how
many tours are public, need completion, or changed on the latest run. Active-agency positive
visibility copy exists in the catalog but is not rendered by the header's non-active-only
condition.

**[EVIDENCE-BACKED]** the approved overview API supplies all decision facts and safe sync
states in one bounded response, so this task needs no crawler inference or extra filtered
tour-list requests.

## 3. Decided behavior

1. Add a dashboard-local overview API hook/types and render a `TourOverviewCard` immediately
   below the header whenever an agency exists. Keep the no-agency journey focused on the
   existing agency-profile setup action.
2. The card title is «وضعیت تورهای شما» / “Your tour visibility”. Its primary statement is
   state-specific:
   - active + public rows: «{count} تور شما در ورَوی نمایش داده می‌شود»;
   - active + zero: «هنوز توری برای نمایش ندارید»;
   - pending: «{count} تور آماده دارید؛ پس از تأیید آژانس نمایش داده می‌شوند»;
   - suspended: «{count} تور آماده دارید، اما فعلاً عمومی نیستند».
   Use locale formatters for every count.
3. Show compact supporting facts only when non-zero: needs attention, website/manual source
   split, and source confirmation. Candidate copy states that the tour was not found in the
   latest complete read but remains visible until the next complete read confirms removal;
   do not call it removed.
4. The card's one primary CTA links to `/dashboard/my-tours`: «ثبت اولین تور» at zero and
   «مدیریت تورها» otherwise. A member without `tour:write` sees «مشاهدهٔ تورها و ظرفیت‌ها».
   Do not open the create modal from the dashboard or duplicate form state.
5. Merge the home page's website ingestion state into the lower portion of this card:
   - no recorded answer preserves «معرفی وب‌سایت» and «وب‌سایت ندارم»;
   - declined remains a quiet line with undo;
   - awaiting setup/paused/never run/queued/running/healthy/failed use the existing semantic
     tones and link to `/dashboard/agency/website` for management;
   - a healthy latest result says how many were checked and, when non-zero, new/updated;
     a zero-change run says no changes were found;
   - a failed attempt says it did not complete and links to website details, without raw
     error text or unsupported promises about an automatic fix.
6. Remove the separate `WebsiteStatusCard` after all of its current actions/states are
   preserved in the overview. Replace `NextUpCard` with one compact Instagram publishing
   card; remove the unavailable inbox teaser from the dashboard rather than giving it equal
   space to live work.
7. Keep `SetupChecklist` for setup context and its completed collapse behavior, but once an
   agency exists its buttons are secondary. Update copy that currently says all tools become
   available only after Instagram connection; tour listing is already available.
8. Render overview loading/error/empty content inside the overview position through
   `DataView`. Retry refreshes only the overview. Validate Persian first, then English.
9. While touching this page, converge its panels to the documented dashboard treatment
   (`rounded-2xl border-line`, flat surface, `gap-4`, `p-4 lg:p-5`) without styling unrelated
   dashboard domains.

## 4. Scope

**In:**

- Dashboard overview hook/types, tour/sync card, state-specific fa/en copy and hierarchy.
- Preservation/merge of existing home website actions, compact planner path, removal of the
  future inbox teaser, and local design-language convergence.
- Responsive, RTL/LTR, permission and independent async-state behavior.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Changes to `/dashboard/my-tours` cards/forms/filters | The home CTA lands on an already complete operational surface. |
| Crawl history charts or a list of past runs | Latest state answers the approved dashboard job. |
| Agency-triggered retry/run-now | Not part of the current crawler ownership contract. |
| Lead, booking, impressions or click analytics | No corresponding source data or approved claim exists. |
| Public tour-page SEO | Owned by the separate lifecycle SEO brief. |
| Dashboard-wide visual cleanup | Only the touched home surface converges under the drift register. |

## 5. Decisions and blockers

None — this brief is decision-complete once its overview API dependency has landed.

## 6. Verification bar

- `pnpm --filter pwa lint` passes and its diff contains no unrelated auto-fixes.
- Through nginx and the real agency-scoped API, Persian RTL and English LTR renders are
  checked at a narrow phone viewport and a wide desktop viewport for: no agency; active
  agency with zero tours; active with public/attention/source counts; pending; suspended;
  candidate source confirmation; every website-sync state; and overview error/retry.
- A no-agency user still reaches agency registration first. Once an agency exists, the tour
  card is directly below the header and contains the only primary action; Instagram setup
  and planner remain reachable without claiming tours are locked.
- The zero-tour CTA reaches `/dashboard/my-tours` and allows the existing create flow for a
  writer. A read-only member gets no add promise and reaches tour/capacity viewing.
- Website add, “no website”, undo and manage actions remain functional after the old card is
  removed; healthy/failed/latest-result copy matches the API response and never displays a
  raw error.
- An overview request failure leaves header, setup and Instagram content usable and retrying
  it does not refetch or blank the whole page.
- The accessibility snapshot has one `h1`, descriptive link/button names, visible status
  text independent of color, keyboard focus, and no clipped primary action in either locale.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/e4-agency-shell.md` §§2.3 and 3 — dashboard front-door hierarchy and merged tour/website overview. |
| Milestone status, blocker, or next step | None. |
| Product scope, priority, or gate | `docs/product/mvp.md` E4-4 only if the dashboard overview becomes stable scope wording. |
