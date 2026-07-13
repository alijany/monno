# Agency Web Presence as a Product Opportunity

**Status: discovery** (2026-07-13). An observation from M2 pilot work, parked here so it
shapes strategy without derailing the MVP spearhead. No build commitment.

## The observation

While hand-authoring recipes for three real agencies (M2), the striking finding wasn't
crawling difficulty — it was that even a relatively well-known agency like **Namigasht**
has a structurally broken web presence, and the problems hurt *them* far more than they
hurt our crawler:

- **Trust-breaking basics**: broken TLS certificate chain (browsers warn customers away;
  we had to set `insecureTls` to crawl it).
- **Information architecture**: inconsistent page structures across tour types, hotel
  options buried in prose (mahbantour), ~9 empty category pages (mahbantour), no stable
  tour identifiers on some sites.
- **Actively wrong information**: mahbantour's "موجود" badge still showing on tours whose
  own page says they've expired — the exact "clicked a dead tour" failure our trust
  pillar treats as fatal.
- **Zero SEO/structured data**: no schema.org markup, no canonical URLs, no sitemaps, no
  meaningful metadata — invisible to Google's rich results and to AI answer engines,
  which increasingly *are* how travelers search.

If Namigasht — a known brand — looks like this, the long tail is worse. This is a
market-wide capability gap, not one agency's negligence.

## Why this is an opportunity, not just friction

The MVP already positions us as the **reference** (مرجع) travelers calibrate prices
against. This observation extends the same position toward agencies: we can become the
party that makes an agency *legible* — to travelers, to Google, to AI assistants, and
incidentally to our own engine.

What makes our position unusual:

1. **We already generate the diagnosis for free.** The extraction engine's health
   reports, failure records, and the onboarding scorecard
   (`agency-site-standards.md`) are, verbatim, a *site audit* — produced as a byproduct
   of ingestion, at zero marginal cost.
2. **We already build the fix's core asset.** A structured, deduped, fresh tour record
   (`TourEntity` + variants) is exactly the content a well-built agency site needs. A
   hosted, SEO-correct canonical tour page is a rendering problem, not a data problem —
   and the data is the hard part we've already solved.
3. **The incentives loop back into the engine.** Every structural improvement an agency
   makes (or lets us host) makes their data cheaper to keep fresh — fewer M5 repairs,
   higher accuracy, better capacity signals. The web-presence product *pays for* the
   platform's data-quality problem instead of competing with it.

This also rhymes with history: the site-builder idea already surfaced in earlier
discovery (`history.md`), and the Instagram-agent doc ranked it against other spearheads.
The new information from M2 is that the wedge doesn't need to start as "buy a website" —
it can start as a **free report card** generated from data we already have.

## Possible product ladder (each rung independently valuable)

1. **Site report card (near-free to build).** At onboarding, hand the agency a scored
   audit: trust issues (TLS), wrong-information issues (stale availability), SEO gaps,
   structure gaps. Generated from the standards scorecard + crawl health. Works as a
   sales tool for onboarding itself ("we found X tours; here's what's costing you
   customers") even if nothing else is ever built.
2. **Hosted canonical tour pages.** SEO-correct, schema.org-marked, fast pages for the
   agency's tours on our infrastructure (their subdomain or ours), fed live from the
   engine — including correct availability, which their own site gets wrong. The agency's
   chaotic site keeps existing; the canonical layer sits in front for search.
3. **Structured-feedback tooling.** "Fix these 5 things and your fill-rates/ranking
   improve" — the standards ratchet (`agency-site-standards.md`) delivered as product
   instead of policy.
4. **Full site product.** The site-builder from earlier discovery — furthest away, only
   worth revisiting once rungs 1–2 prove demand.

## Strategic cautions (why this stays in discovery)

- **The spearhead is the traveler-side price reference.** This must not dilute MVP focus;
  the only near-term action is capturing the diagnosis data we already produce (which
  the standards doc's scorecard does anyway).
- **Neutrality tension.** The MVP doc commits to being بی‌طرف — a referee travelers
  trust. Selling web services to the agencies we rank creates a perceived
  conflict-of-interest ("do paying agencies rank better?"). Any productization needs an
  explicit answer (e.g., presentation services never affect ranking; ranking inputs stay
  published).
- **Don't build ahead of demand.** Rung 1 is a sales artifact, not a product; rungs 2+
  wait for pull from real agencies.

## Next discovery steps (cheap, non-engineering)

1. When onboarding the next pilot agencies, produce the rung-1 report card manually from
   existing health data and *show it to them* — measure the reaction. That's the whole
   experiment.
2. Ask the two questions that price rung 2: "who built/maintains your site, what does it
   cost you yearly?" and "what would a page that ranks on Google for «تور کیش» be worth?"
3. Track, per onboarded agency, how many Tier-1/Tier-2 standards failures they have —
   the aggregate is the market-size estimate for this offering.
