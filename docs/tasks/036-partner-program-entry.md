# Task — Help potential sales partners find and start their application

Filename: `036-partner-program-entry.md`.

**Written:** 2026-11-27 · **Product backlog:** E10-1 (`docs/product/mvp.md` §E10)
**Depends on:** 024 landing (`/dashboard/partner` and its dashboard navigation item).
**Lands in:** this repository (project-only).
**Source:** 2026-11-27 partner entry-point research and owner's request for a separate brief.

## 0. Working set

**Read:** `apps/pwa/AGENTS.md`, its referenced public-page design guidance, `docs/engine/e7-public-site.md` §Surfaces, and `docs/discovery/partner-tour-sales.md` §Agency offers and partner storefronts.

**Files and precedents**

```text
apps/pwa/src/app/[locale]/for-agencies/page.tsx              Public shell and localized metadata
apps/pwa/src/components/layout/layout.component.footer.tsx  Public site links
apps/pwa/src/app/sitemap.ts                                 Localized public route entries
apps/pwa/src/components/auth/auth.component.protected-route.tsx  Preserves the destination for sign-in
apps/pwa/src/components/auth/auth.component.modal.tsx        OTP flow and local redirect validation
apps/pwa/src/app/[locale]/dashboard/partner/                Application and status from 024
apps/pwa/src/components/dashboard/dashboard.constants.route-groups.tsx  Dashboard entry from 024
```

## 1. Outcome

A creator, channel owner or publisher can discover the sales partner program from the site footer or a link shared by Veravoy or an agency. They understand how the program works before signing in. From the public page, they can reach the application or check an existing application in the dashboard.

## 2. Evidence and reason

024 gives signed-in users a form and a status page. The public entry also gives the team and agencies a single URL they can share in a direct message or email. GetYourGuide links to its creator program from its traveler-facing footer and reviews applicants. TourRadar gives prospective ambassadors a public page with an application and a sign-in action. [GetYourGuide footer](https://www.getyourguide.com/praia-santa-eulalia-l246367/) · [GetYourGuide review process](https://partner.getyourguide.support/hc/en-us/articles/21088053482653-Community-application-101) · [TourRadar Ambassador page](https://www.tourradar.com/llp/ambassador)

## 3. Decided behavior

1. Add the localized public page `/for-partners` with the existing public shell. Explain who can apply, what information is needed, how Veravoy reviews applications, and how partners earn a commission on completed sales of eligible agency tours. Explain that agencies set the commission and that tours and storefront tools become available as the program rolls out. Use localized page metadata and include the route in the sitemap.
2. Add a footer link labeled `همکاری در فروش تور` / `Partner with us`. Use the same public URL for links shared manually by Veravoy or agencies through Instagram, Telegram or email. Anyone with the link can read the page while signed out.
3. The primary action `ثبت درخواست` / `Apply` and the secondary status link both lead to the localized `/dashboard/partner` page. Signed-out users go through the existing OTP flow and return to that destination after signing in or creating an account. Preserve the current locale. Reuse the existing local redirect and authentication guard for the destination. The role guard from 024 still governs access. Signed-in eligible users see the existing form or status for their account. The existing dashboard navigation item is their in-app return path.

## 4. Scope

**In.** Public page, public footer link, localized copy and metadata, and the hand-off to the 024 applicant page.

**Adjacent work.** Invitations to named partners for a particular tour, private offers, and invitation delivery from the app require their own product decision. Manual sharing uses the public URL and carries no approval or offer entitlement. Partner terms and acceptance remain on the launch track defined by 024 and E10.

## 5. Decisions and blockers

The page depends on 024 for the guarded application, status view, and dashboard entry. The entry flow is decision-complete.

## 6. Verification bar

- In `fa` and `en`, a signed-out visitor can reach the public page from the footer or by opening the shared URL directly. The rendered page states who can apply, how review works, and how commission is earned. Verify at 375px and 1280px.
- Starting from the public CTA, a new user who completes OTP reaches the 024 form in the original locale. Before OTP succeeds, the form stays protected.
- A signed-in eligible user without an application reaches the form directly. A returning applicant sees their existing status through both the public status link and the existing dashboard entry.
- An authenticated account without the role required by 024 remains subject to its existing access rules.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Public route and sign-in hand-off land | `docs/engine/e7-public-site.md` §Surfaces records the public route and dashboard destination. |
