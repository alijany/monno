# Task — Link tour options to verified hotels during crawls

**Written:** 2026-12-04 · **Product backlog:** none
**Depends on:** the nullable `TourVariantEntity.hotel` link and the approved catalog (`docs/engine/tour-variants-and-pricing.md` §8), both delivered
**Lands in:** this repository (project-only)
**Source:** Founder-approved hotel matching for the first production launch.

## 0. Working set

Read the backend guide, `docs/e1-state.md` §Implemented contract and §Validation state,
and `docs/engine/tour-variants-and-pricing.md`. In `apps/core-api/src/tour/` follow
`tour.sink.ts` for structured ingestion and `tour.variant.helper.ts` for variant keys.
Orders snapshot the option in
`apps/core-api/src/tour-order/tour-order.service.ts`.

## 1. Outcome

A crawl links a tour option to a verified hotel as soon as the source identifies one
property unambiguously. The operator can inspect unmatched options and their source text.

## 2. Evidence and reason

Namigasht extracts named options. Destination extraction failed validation on two other pilot
recipes. The development sample on 2026-12-04 had eight tours and two named options
(Marina Park and Toranj), both on one tour with the raw destination Kish. A tour destination
alone can be ambiguous on multi-stop trips.

## 3. Decided behavior

- Match after extracting the raw option. Require a trusted hotel city and a single exact normalized match to an independently verified name or reviewed alias of an approved hotel in that city.
- Report ambiguous, missing, vague or multi-city evidence with the original text. Preserve a verified link on a later incomplete crawl. Keep recipe DSL and publication behavior intact.
- On a later crawl, attach a newly established match to the same variant in place. Keep tour-level accommodation text in its original field when the source provides no structured option.

## 4. Scope

Matching and reporting run during initial ingestion and subsequent crawls of the same tour.
A manually approved hotel suffices for verification. The Namad import has its own acceptance bar.

## 5. Decisions and blockers

None: the persisted variant relation exists (`TourVariantEntity.hotel`).

## 6. Verification bar

- Crawl a new tour with one named option, a verified city and a reviewed hotel alias. Check the link on that first run. Confirm capacity and place an order, then replay with incomplete matching evidence. Verify the same hotel link, variant key, ID, capacity, price range and order snapshot.
- Start another option unmatched. Supply a verified alias and crawl the same tour again. Verify that the original option gains the link and a repeat crawl creates no duplicate.
- Exercise same-name candidates in one city, a pending proposal, a multi-stop tour with unknown hotel city and unspecified accommodation. Check the reasons for unresolved matches and the displayed source text. A tour with only tour-level accommodation text still follows its original publication and destination-resolution path without acquiring a sellable variant.

## 7. Documentation impact

Update `docs/engine/tour-variants-and-pricing.md` for matching and
`docs/e1-state.md` when measured crawl readiness changes.
