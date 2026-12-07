# Partner Tour Sales

Product model · 2026-11-27

Iranian travel agencies set a commission on specific tour departures. Approved sales
partners, such as publishers and owners of websites or social accounts, choose tours to promote
through individual sales links or their own storefront. The storefront can use the
partner's domain. Travelers book and complete payment in Monno, the agency runs the
tour, and the partner earns on completed sales attributed to their promotion.

Monno provides the sales infrastructure and does not sell tours of its own. This channel
is why the commission rule in the
[product strategy](../product/overview.md#5-invariants-assume-fixed-unless-explicitly-revisited)
was revised (invariant 6, 2026-11-27).
The [current MVP](../product/mvp.md) describes the traveler inquiry and agency follow-up flow.
Rinko struggled to attribute final agency sales conducted offline. Keeping payment in Monno
lets a purchase stay attributed to the partner even when the traveler needs help before paying.
[Project background](../product/overview.md#2-lessons-already-paid-for-dont-relearn)

## Decisions of record (2026-11-27)

Founder decisions on how the channel is delivered. The sections below them describe
requirements and references.

1. **Monno's role.** Monno provides affiliate sales infrastructure for agency tours and
   does not sell tours of its own. Revenue is the Monno sales fee defined in the
   [money flow](#money-flow); see
   [invariant 6](../product/overview.md#5-invariants-assume-fixed-unless-explicitly-revisited).
2. **Storefront address.** Each approved partner's hosted storefront is served at
   `{slug}.monno.ir`. A connected partner domain comes later and points at that
   storefront host.
   - **Infrastructure:** the production setup uses a wildcard DNS record and a wildcard TLS
     certificate issued through the DNS-01 challenge (infrastructure change approved).
   - **Reserved names:** slugs that collide with platform hosts or impersonate Monno
     functions are reserved, for example `www`, `api`, `admin`, `app`, `pay`, `support`,
     `mail` and `staging`.
3. **Checkout location.** Travelers browse on the storefront host and pay on the main
   Monno domain. The hand-off carries signed partner and offer attribution, because
   cookies and login do not cross hosts. Checkout therefore shows the same disclosures on
   every entry path.
4. **SEO.** A storefront tour page sets its canonical URL to the Monno tour page.
   Storefront home and collection pages are the partner's own curation and keep their own
   canonical URL.
5. **No partner code.** Storefronts are subdomains of `monno.ir`, which browsers treat
   as the same site. Storefronts therefore render only Monno-built components: no partner
   HTML, scripts, embeds or custom CSS. Partner-supplied code would need a separate
   registrable domain and a new decision.
6. **Themes.** Storefront pages are built with [Puck](https://github.com/puckeditor/puck),
   using `@puckeditor/core` (dependency approved). Partners arrange a closed set of
   Monno blocks, such as hero, partner profile, tour grid, filters, FAQ and rich text,
   and choose theme tokens such as logo, colors, font and corner radius. Templates are
   starting page documents in Puck's data format.
   - **Fixed parts:** the header, footer, Monno booking notice, and legal and support
     links sit outside the editable area.
   - **Tour data:** the tour grid reads live offer data when the page renders, so a saved
     page never stores prices or capacity.
7. **Commission base (2026-12-07).** Partner commission is the order's rate applied to
   what the traveler actually pays for the tour, not to a listed price, so departures,
   hotel options and agency quotes with different prices all earn the same percentage.
   - **Base:** the toman collected for the tour on that order, all payments together
     (deposit and balance), less refunds. It is computed once per order and floored to
     whole toman.
   - **Excluded:** anything that is not the agency's tour price, such as a Monno service
     or gateway fee charged to the traveler and pass-through charges like a per-traveler
     issuance fee.
   - **Cancellation:** a booking the traveler cancels earns no commission, even when the
     agency keeps a penalty (see [Effect on commission and fees](#effect-on-commission-and-fees)).
   - **Disclosure:** the agency's rate field states that the percentage applies to the
     price the traveler pays. A partner sees the catalog's per-traveler range as an
     estimate and the actual figure once an attributed order is paid; a quoted order can
     fall outside that range.

### Puck spike findings (2026-11-27)

Tested in a standalone Next.js 16.3 / React 19.3 app with `@puckeditor/core@0.24.2`
(MIT), using a Persian RTL page and the system Edge browser.

| Area | Result |
| --- | --- |
| Compatibility | Installs and builds with Next.js 16.3 (Turbopack) and React 19. The package has no install scripts. |
| Storefront rendering | `Render` from `@puckeditor/core/rsc` renders the page as a server component, and the page builds as a static route. An async server component inside a block, the stand-in for live tour data, renders correctly. The editor needs a client configuration with the same fields and a client-side preview of the data blocks. |
| RTL and Persian | Under `dir="rtl"`, the editor shell, side panels and canvas iframe mirror correctly. The `dictionary` prop translates the built-in editor text, with 73 keys covering header, sidebar, outline and rich-text toolbar strings. Block and field labels come from our configuration. |
| Network | The default `puck.css` loads its font from `cdn.puck.run`, and that request failed in testing. `@puckeditor/core/no-external.css` makes no external requests. Use the latter. |
| Published-page safety | On the rendered storefront, rich text is re-parsed through Tiptap's schema. Injected `<script>`, `<img onerror>`, `<iframe>` and `javascript:` links were removed. Unknown block types are skipped. |
| **Editor safety (blocking)** | The editor canvas is an unsandboxed `about:srcdoc` iframe with the same origin as the dashboard, and it first renders stored rich-text HTML unchanged. A stored `<img onerror>` payload ran inside the canvas, and code there could read the parent page's `localStorage`, where the dashboard bearer token is kept. The editor shows unknown block types as placeholders. |
| Dependency hygiene | `@puckeditor/core` depends on `@puckeditor/cli` at `latest`, which currently resolves to a canary build. The runtime and RSC entry points do not import it. `@vercel/detect-agent` prints an "AI agent detected" message during builds. |

Conditions for adopting Puck:

- The API validates every saved page against an allowlist of block types, fields and
  value types. Rich text is stored as a Tiptap JSON document, or as HTML sanitized on the
  server; raw partner HTML is never stored.
- Any page shown to staff for review is rendered with `Render`, not in the editor.
- The app imports `no-external.css` and sets editor text through a localized `dictionary`.
- A pnpm override pins `@puckeditor/cli` to the exact reviewed version. It has no stable
  release; every published version is a canary build.

With these conditions met, the visual editor can ship in the first storefront version.

## International model references, in priority order

Give the largest relevant products first weight where they show the same behavior.
Group-level booking values indicate the scale of the parent travel platforms. Booking and
catalogue figures indicate the reach of the experience marketplaces. Definitions and periods
vary, so the figures guide reference priority within broad groups. Creator-program reach is
stated separately where published.

### Large travel platforms

| Product | Published scale | Model relevance |
| --- | --- | --- |
| Booking.com Affiliate Partner Program | Booking Holdings reported $186.1B in gross bookings for 2025 across its travel services. | Partners promote offers and earn on qualified bookings. For attractions, Booking.com explains its platform role, the service provider's role, how it arranges payment and where to go for help. [2025 results](https://www.bookingholdings.com/wp-content/uploads/2026/02/Q4-25-BKNG-Earnings-Release.pdf) · [Affiliate program](https://www.booking.com/affiliate-program/v2/index.html) · [Attraction booking and support](https://www.booking.com/content/how_we_work.html) |
| Expedia Travel Shops | Expedia Group reported $119.6B in gross bookings for 2025 across the group. | Partners have trackable product links and hosted, shareable shops built around curated collections. Travel Shops currently promotes hotel recommendations. Expedia handles bookings and traveler support in its creator program. [2025 filing](https://www.sec.gov/Archives/edgar/data/1324424/000132442426000008/expe-20251231.htm) · [Creator program](https://partner.expediagroup.com/en-us/solutions/build-your-travel-experience/travel-creator-program) · [Travel Shops](https://creator.expediagroup.com/creator/travel-shop) |

### Large experience marketplaces

| Product | Published scale | Model relevance |
| --- | --- | --- |
| Klook Kreator | Klook reported 426,000 bookable offerings in October 2026. It announced rollout of Kreator Shops to 30,000+ creators across 88 markets in September 2026. | Klook began with personalized affiliate links and added one shareable storefront that creators curate. Use both entry points when evaluating discovery from a specific post and browsing from a profile. [Company update](https://www.klook.com/newsroom/F-1-update/) · [Kreator Shops rollout](https://www.klook.com/newsroom/klook-social-commerce-kreatorshops-kreatorverse-2026/) |
| GetYourGuide Creator Community | 33M+ experiences booked in 2025. | The program screens creators for fit and activity. Members can share a storefront or a guide with their own recommendations, and the program publishes a commission rate. The storefront URL is issued by GetYourGuide. [2025 scale](https://www.getyourguide.press/blog/top-of-mind-all-eyes-on-us) · [Application criteria](https://partner.getyourguide.support/hc/en-us/articles/21088053482653-Community-application-101) · [Creator Storefront](https://partner.getyourguide.support/hc/en-us/articles/26836374696861-Creator-Storefront-step-by-step-guide) |
| Viator Partner Program | Tripadvisor reported about 22.9M experience bookings powered by Viator in 2025. | Creators can share product links or curated selections. Viator publishes a program commission and pays it after eligible experiences are completed. Travel agents have a dedicated booking flow. [2025 results](https://www.sec.gov/Archives/edgar/data/1526520/000119312526047622/trip-ex99_1.htm) · [Creator program](https://partnerresources.viator.com/creator/) · [Agent booking and payout](https://agentcenter.viator.com/resources/making-a-booking/) |

### Specialist references

- **TourRadar** reports 50,000+ multi-day tours and 2,500+ operators. Creators can
  share tour links, and TourRadar charges after confirmation for bookings that require it.
  Use this for package tours and assisted purchases. [Scale](https://www.tourradar.com/about)
  · [Partner program](https://www.tourradar.com/rise/how-it-works)
  · [Payment flow](https://help.tourradar.com/en/operators/how-are-payments-made-by-travelers)
- **Rezdy** reports 100,000+ experiences in its distribution network. Operators choose which
  tours to list and set a percentage or net rate. Use this to assess control over offer terms.
  [Network](https://rezdy.com/partners/) · [Marketplace rates](https://support.rezdy.com/hc/en-us/articles/19867795040412-Marketplace-Set-Up-1-How-to-Configure-Marketplace-Settings)
- **Turneo** gives rate control to the organizer, lets the hotel select offers for its store,
  and processes payment and settlement. Use this for the interaction between operator terms,
  partner curation and central checkout. [Turneo Local Experiences](https://www.turneo.com/solutions/local-experiences-management)
- **TripShock** operates booking and support for a co-branded activity store on the
  partner's dedicated ECBYO Activities domain. It shows how a partner's domain can present a
  curated store while the booking platform handles the order. [ECBYO launch](https://partners.tripshock.com/tripshock-and-emerald-coast-by-owner-launch-new-activities-marketplace-for-gulf-coast-travelers/)
  · [TripShock partner terms](https://partners.tripshock.com/tripshock-affiliate-program-terms-of-service/)

## Assessment of the Monno model

| Part of the model | What the references support |
| --- | --- |
| Partner approval and attribution | GetYourGuide screens creators for fit and activity. Expedia, Klook and Viator show how partners can share individual offers and receive credit for bookings. |
| Tour links and storefronts | Expedia, Klook, GetYourGuide and Viator give partners shareable links and curated storefronts. TripShock adds the example of a storefront using a partner's domain with platform-managed booking and support. |
| Agency-set commission | GetYourGuide and Viator publish commission rates at the program level. Monno gives the rate decision to the agency for each departure, following the operator-set models in Rezdy and Turneo, with common rules for how earnings are shown and paid. |
| Checkout and fulfillment | Booking.com, GetYourGuide and Viator describe the roles of the marketplace and the operator during booking, payment and support. TourRadar shows how a booking can wait for the operator's confirmation before payment. Lastsecond is the primary reference for agency payout milestones and traveler-facing cancellation rules. Rezdy shows how to pay the agency before the tour and the sales partner after it. [GetYourGuide booking terms](https://www.getyourguide.com/c/general-terms-and-conditions/) · [Viator booking terms](https://www.viator.com/support/termsAndConditions) · [Lastsecond online tour terms](https://lastsecond.ir/pages/online-tour-terms) · [Rezdy payout timing](https://support.rezdy.com/hc/en-us/articles/19867795040412-Marketplace-Set-Up-1-How-to-Configure-Marketplace-Settings) |

## Agency offers and partner storefronts

- An agency chooses which departures to make available to partners and sets the commission
  within the program's common terms. Each offer includes price, capacity, inclusions and
  cancellation terms. The partner sees their potential earnings before promoting an offer.
- Monno approves sales partners based on identity, control of the declared channel,
  relevance of the audience and accuracy of past promotions. Approved partners choose
  which offers to promote and can share an attributable link for each tour through their
  site, social accounts or other sales channels.
- Each approved partner can publish a branded storefront with the tours they select.
  Travelers can browse the storefront and filter its offers by departure date, origin
  and price. The partner can share the Monno-hosted storefront address
  (`{slug}.monno.ir`) or connect their own domain. Both storefront addresses lead to the
  same Monno purchase experience.
- Apply consistent attribution to orders from individual links and partner storefronts,
  including orders completed in Monno after a call or message. Program terms explain
  how attribution works if multiple partners introduce the same order.
  Decided 2026-11-29: the last successful hand-off wins, for 10 days — see
  [Partner sales §Attribution](../engine/partner-sales.md#attribution).

## Booking and payment requirements

1. **Booking decision (2026-11-29).** The agency can enter and edit one capacity count per
   departure from its tour list. The agency chooses the number. Label it “Capacity” and
   describe it in seats, without suggesting exclusivity. With a final toman price and enough
   available seats, hold seats during checkout. Show the response deadline and full-refund
   promise before collecting money. A verified payment holds the seats pending the agency's
   final confirmation at the paid price. Rejection or a missed response deadline automatically
   starts a full refund. The traveler can follow it through completion. When price or capacity
   needs an inquiry, the agency can first confirm a quote and hold seats through its payment
   deadline. Both paths use Monno checkout.
2. **Before payment, the traveler must see the operating agency's name, Monno's role in
   the booking, and a clear way to follow up on the order.** Place all three in the checkout
   itself. Explain that the agency runs the tour and what Monno handles for the traveler.
   Provide a support link or other actionable contact route. The rule applies to direct links,
   partner shops and partner domains.
3. Repeat those details in the confirmation or receipt, with an order reference and a
   visible route to check status, request a change or cancellation, and follow up on a refund.
   The agency is the traveler’s contracting party for the tour. Monno manages checkout,
   order support and refunds on the agency’s behalf. The purchase terms identify the agency
   receiving the tour proceeds and explain how to contact Monno.
4. The partner sees the booking status and whether their commission is pending, payable,
   paid or adjusted. The agency's terms show the partner commission, Monno fee and payout
   schedule separately. The [money flow](#money-flow) defines how the shares change.
5. In public discovery, identify whether a departure can be bought or still needs an agency
   inquiry. Keep organic ranking independent of partner commission.

## Money flow

### Price and collection

- For orders requiring a quote, the agency confirms availability, the toman amount due and the quote expiry. An offer
  priced partly or entirely in a foreign currency shows the original denomination, the
  agreed conversion basis and the toman amount before the traveler pays. Full payment
  within the quote window locks the confirmed price. An expired quote requires a new offer
  that the traveler accepts. An agreed change to the booked services can have a new price.
- For a deposit and balance, state whether the full toman price is fixed or the outstanding
  foreign-currency balance is converted when collected, and state the rate basis and due
  date. Record the actual toman amount of each payment. Both payments belong to the same
  Monno order. For refunds, apply the booking terms to the actual amounts paid in toman
  and return the resulting amount without a new currency conversion.

### Agency and partner payouts

1. The agency's net proceeds become payable before the tour, within a short payout window
   specified in the agency terms. Both verified payment and final agency confirmation are
   required before releasing proceeds. A later cancellation, including an agency canceling
   the tour after payout, follows the refund and recovery rules below. For staged orders, use the signed contract for the deposit and
   the confirmed booking documents for the balance when those milestones apply. This gives
   the agency funds to secure services. After receipt, the agency controls its currency
   conversion and supplier purchases. The agency terms assign any currency risk if Monno
   misses the agreed payout window. The confirmed traveler price still applies.
2. Calculate the agency's net proceeds from confirmed collections less refunds, provisional
   partner commission, the provisional Monno sales fee and any agreed refund reserve.
   Each payout covers the eligible portion still owed after previous payouts. Show the
   breakdown and expected payout date. Release any remaining reserve after the tour and
   resolution of open refund claims on that amount. Partner commission is provisional from
   purchase and becomes payable after the tour runs, on the eligible amount remaining after
   refunds. The Monno sales fee uses the same eligible base. The agreed rates stay with the order.
3. Monno handles approved refunds. Before releasing funds early, agree who funds a refund
   shortfall, how much is covered and when the funds are available. Use funds still available
   against the order and the agreed refund funding for any shortfall. The agency is responsible
   for the refundable share it has received. Monno reverses the applicable share of its fee
   and adjusts partner commission. If a share has already been paid, record the adjustment
   against the original order and recover it from the recipient's next payout or as an amount
   due. The traveler's refund follows the order terms independently of that recovery.

Lastsecond ties release to contract and document milestones in Articles 2 and 9 of its online
terms. The exact payout window above is agreed by Monno and each agency. Rezdy provides a
separate precedent for paying the supplier at booking and the partner after the activity.
[Lastsecond online tour terms](https://lastsecond.ir/pages/online-tour-terms) · [Rezdy payout timing](https://support.rezdy.com/hc/en-us/articles/19867795040412-Marketplace-Set-Up-1-How-to-Configure-Marketplace-Settings)

## Cancellations, refunds and penalties

Use Lastsecond's online tour terms and the tour contract they publish as the reference for
traveler-facing rules. Show the applicable policy, exact cutoffs, and any component rules or
fees before payment. Keep the accepted terms with the order. Capture the time and reference
of the cancellation request so a later review uses the cutoff at which the request was made.
[Lastsecond online tour terms](https://lastsecond.ir/pages/online-tour-terms)

### Traveler cancels a predefined package

Article 12 gives the baseline for voluntary cancellation by the traveler. Apply the penalty
to the contracted price of the canceled package and return the remainder of what was paid.
The booking terms state what happens if the penalty exceeds amounts already paid. The table
assigns shared cutoff boundaries to the lower penalty and shows refund percentages assuming
full payment. [Lastsecond tour contract, Article 12](https://lastsecond.ir/pages/online-tour-terms)

| When Monno receives the cancellation request | Penalty | Refund on a fully paid package |
| --- | ---: | ---: |
| At least one month before departure | 20% | 80% |
| At least 21 days and less than one month before departure | 30% | 70% |
| At least 72 hours and less than 21 days before departure | 50% | 50% |
| Less than 72 hours before departure | 70% | 30% |

### Other cancellation and refund cases

| Case | Traveler-facing rule based on Lastsecond |
| --- | --- |
| Agency cannot supply the tour | Return the full amount paid. Lastsecond's online Article 8 gives three working days as its published non-supply refund commitment. The tour contract's Article 3 addresses early notice and possible additional compensation for late notice or repayment. Monno handles the request and gives the traveler the applicable refund deadline. |
| Separately priced flight, hotel or other service | Apply the disclosed rules for each affected component. The hotel voucher can specify a non-refundable booking, a cutoff, or a one-night deduction. The reference's tour contract Article 5 also lists a 50,000 toman per-traveler issuance and cancellation service charge that the agency may apply. Show any applicable charge in the purchase terms and the refund breakdown. |
| Airline cancels the flight | Apply the airfare and other component terms. Offer the next suitable flight with the traveler's agreement and disclose any price difference before acceptance. The tour contract distinguishes this case from an agency canceling the entire tour. |
| Traveler misses the tour or leaves a hotel early | Use the disclosed no-show or unused-service terms. The tour contract allows applicable no-show costs and gives no refund for early hotel departure in the stated cases. A tour the agency failed to provide follows the supplier-failure rule. |
| Traveler misses a document, signature or required visa appointment deadline | Apply the disclosed cancellation terms if the deadline causes the booking to be canceled. The online terms allow cancellation after missed document or signature deadlines. The tour contract uses its package penalties when failure to attend required visa steps causes the refusal. |
| Visa is refused or delayed despite the traveler's compliance | Deduct documented applicable visa, flight and hotel costs and return the remainder. For companions who cancel, use their applicable cancellation terms. The reference has a specific rule for eligible immediate family members that deducts visa, flight and one night's accommodation. |
| Traveler cannot leave or enter the destination | The tour contract calls for documented costs incurred on behalf of that traveler. Show the applicable costs in the order's refund breakdown. |
| Part of the booking changes or a promised service is missing | For a traveler-requested change of date, hotel or party size, confirm the revised price and terms with the traveler. For an omitted service such as a transfer, review the service and documented expense, then record any reimbursement or refund on the order. Group cancellation or refund requests come from the booking representative. |
| Force majeure | Apply the offer's disclosed rule and any specific directions applicable to the disruption. Article 31's reference ties certain refunds to amounts recovered from the original suppliers. A product may promise a higher refund, as Lastsecond does for Blind Tour. Any such promise must identify who covers the difference. |

[Lastsecond online terms and tour contract, Articles 3–6, 10, 12–15, 19–21, 24–25 and 31](https://lastsecond.ir/pages/online-tour-terms) · [Lastsecond Blind Tour](https://lastsecond.ir/blind-tour)

### Effect on commission and fees

The treatment of partner commission and the Monno sales fee is part of Monno's commercial
model. An expired quote or failed payment with zero collections creates no refund or earnings.
A canceled booking earns no sales commission or fee. The agency keeps any cancellation penalty
or documented supplier deduction it is entitled to under the order terms. For a partial refund,
recalculate both earnings on the retained value of eligible services that were delivered. If an
active reservation is a no-show and the agency ran the tour and held the seat, the retained
eligible fare may count as an earned sale under the agreed program terms. Show the paid amount,
each fee or deduction, the refund and its effect on each party's share.
