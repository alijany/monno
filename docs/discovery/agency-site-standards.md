# Agency Website Acceptance Standards

**Status: discovery / v0** (2026-07-13). Defines the minimum bar an agency website must
meet before we take it into the extraction pipeline, and the quality ladder above that
bar. Deliberately loose for the start phase — the bar ratchets up as M4 (AI recipe
generation) makes onboarding cheap and as the "site health" product story
(`agency-web-presence-opportunity.md`) gives agencies a reason to climb it.

## Why standards at all

M2 taught us the real cost driver isn't writing recipes — it's site chaos: broken cert
chains (namigasht), misleading availability badges (mahbantour's "موجود" ribbon on
expired tours), prose-only pricing, unstable structure. Every accepted site is a
recurring maintenance liability (M5 repair loop). Standards are how we say *no* — or
*"not yet, but here's what to fix"* — with a checklist instead of a debate. They also
protect the accuracy gate (E1-3: ≥95% on price/date): a site that can't express its own
prices unambiguously can't pass it.

## Tier 0 — hard requirements (never waived, even in start phase)

An agency site is rejected (for the *website channel* — Telegram/bot/manual channels are
unaffected) if any of these fail:

1. **Recorded opt-in.** Already enforced in code (`TourSink` refuses without
   `consentAt`). Standards don't override the consent invariant, they sit behind it.
2. **Publicly reachable server-rendered HTML** for tour pages — no login wall, no
   hard block of our crawler, reachable from our infrastructure. (JS-only rendering is
   *deferred*, not rejected — it queues for M6/Camoufox.)
3. **One stable URL per tour** for the lifetime of the tour. If the same tour moves URLs
   between crawls with no discoverable identity, per-agency change tracking
   (`externalId`) is impossible.
4. **A discoverable listing** (category pages, archive, sitemap — anything crawlable that
   enumerates tours). We don't guess URLs.
5. **Price and destination stated in the page text** for tours the agency wants listed —
   or an explicit "قیمت تماس بگیرید" pattern we can classify. A page that shows prices
   only in images or only after JS interaction fails (until M6).
6. **Tolerates polite crawling** — serves pages at our `crawlDelayMs` pacing without
   banning. (All three pilots rate-limit bursts; that's fine. Banning paced requests is
   not.)

Tier 0 is intentionally almost embarrassing — all three pilot sites pass it, including
namigasht with its broken TLS (we tolerate `insecureTls`; it costs the *agency* trust and
SEO, which is a Tier-2 finding, not a rejection).

## Tier 1 — expected quality (scored, waived at start, drives effort estimate)

Each is a yes/no check during onboarding review; the score sets crawl-effort expectations
and feeds the site report card:

- Stable native identity per tour (a code like mahbantour's کد تور, a CMS post id like
  tukansafir's shortlink) — otherwise we fall back to url-pattern/fingerprint identity.
- Prices as digits with an explicit currency marker (تومان / دلار) adjacent — the
  namigasht hard-currency lesson.
- Machine-findable dates (a table/label, not only prose) and nights.
- Availability that means something: a capacity signal that actually changes when the
  tour fills/expires (mahbantour's ribbon fails this today).
- Hotel options (variants) in structured markup, not prose — required for variant
  extraction (`docs/engine/tour-variants-and-pricing.md`); prose-only variants degrade
  the site to starting-price-only listing.
- Valid TLS; no mixed content.
- Empty/stale category pages pruned (mahbantour's ~9 empty tags each cost a
  DETECT_FAILED to triage).

**Start-phase rule:** any Tier-1 miss is acceptable, but it's *recorded* on the agency's
site scorecard at onboarding, because (a) it predicts M5 repair frequency and (b) it's
the opening line of the web-presence conversation.

## Tier 2 — excellence (never required; the upsell surface)

schema.org/JSON-LD `Trip`/`Product` markup, canonical URLs, sitemap.xml, sane heading
hierarchy, mobile performance, per-tour OpenGraph. No agency in the pilot set has any of
this. Tier 2 is not an acceptance criterion at all — it's the gap the platform can sell
against (see `agency-web-presence-opportunity.md`).

## Process

1. **Onboarding review** (manual now, M4-assisted later): run the Tier 0 checklist; fill
   the Tier 1 scorecard; store both on the agency record alongside consent.
   - Pass Tier 0 → accept; recipe authoring proceeds; scorecard sets expectations.
   - Fail Tier 0 → don't silently reject: hand the agency the specific failing items and
     offer the non-website channels meanwhile. A Tier-0 failure is a *lead* for the
     web-presence offering, not a dead end.
2. **Continuous**: the crawl health data (`stats.health`, failure records) *is* the
   ongoing scorecard — M5 already plans to consume it for repair; the same data re-grades
   the site over time for free.
3. **Ratchet**: revisit the tier boundaries when (a) M4 lands and onboarding volume
   jumps, or (b) the web-presence product gives agencies a concrete path to comply.
   Candidates to promote to Tier 0 later: valid TLS, structured availability.

## Open questions

- Where does the scorecard live — fields on `AgencyChannelEntity`, or a separate
  assessment entity with history? (Lean: JSON on the channel until it needs querying.)
- Do we publish the standard to agencies as a public document ("چک‌لیست آمادگی سایت")?
  Publishing it converts a private gate into a marketing asset — probably yes, once v1
  stabilizes.
- Threshold for "too expensive to maintain" — after how many M5 repair cycles do we
  downgrade a site to a manual channel?
