# Task — Manage hotels and import Namad data from the dashboard

**Written:** 2026-12-04 · **Product backlog:** none
**Depends on:** 045, the shared hotel catalog, Namad import contract and review operations
**Lands in:** this repository (project-only)
**Source:** Founder request for a platform-admin hotel workspace, using Cities as the precedent for manual data entry and imports.

## 0. Working set

Read both app guides, the hotel catalog contract from 045, and the Managing cities and Import pipeline sections of `docs/engine/locations.md`.

| Precedent | What to reuse |
|---|---|
| `apps/pwa/src/app/[locale]/dashboard/locations/` | Page navigation, searchable city list, create/edit modal, import panel, polling and recent runs |
| `apps/pwa/src/components/locations/locations.component.city-select.tsx` | Select an existing city with country and province filters |
| `apps/core-api/src/locations/locations-admin.controller.ts` and `locations-admin.service.ts` | Platform-admin guard, paged reads, validated edits and field-level overrides |
| `apps/core-api/src/locations/location-import.service.ts` and `location-import.processor.ts` | Run claims, progress, failure recovery and one service for worker and operator entry points |

## 1. Outcome

A platform admin opens Hotels from the dashboard navigation, enters or corrects a hotel by hand, previews a Namad import, resolves uncertain matches and follows the confirmed import to completion.

## 2. Evidence and reason

Cities already supports manual records alongside GeoNames imports and preserves admin corrections when the source refreshes. Brief 045 supplies the corresponding hotel operations through an operator interface. The dashboard needs to expose those same decisions, including the distinction between the registry locality, the matched Monno city and the hotel's own map pin.

## 3. Decided behavior

- **Catalog.** Add `/dashboard/hotels` to platform-admin navigation. Support paginated search by name, alias or Namad code, with city, source and review-state filters. Each result shows name, city, source and review state and opens its editor. Protect reads, uploads, previews, confirmations and edits with the platform-admin API guard.
- **Manual entry.** Create a hotel with a name and a catalog city. Offer the optional names, aliases, address, website, stars and property coordinates supported by 045. Show possible duplicates before saving and allow distinct same-name properties. Imported records show their source values alongside editable catalog values. Submit only changed fields. On reimport, preserve verified edits and their provenance. A manual hotel can later be linked to a confirmed Namad identity.
- **Namad import.** Let the admin submit the authorized export, or start a snapshot from the authorized feed if that is the input established by 045. Preview that specific input before applying it. Show counts and inspectable rows for new hotels, updates, unchanged records, invalid rows and items needing review. Explain missing reference cities, ambiguous matches and conflicting pins per row. Cancelling leaves the hotel catalog untouched.
- **Review.** From the page, compare official name, source locality, address and pin with suggested hotels and cities. Use the existing city picker for an explicit match. Approve an agency proposal, link a confirmed duplicate to its surviving record, accept a verified pin, or leave the item pending. Preserve source evidence, tour-option IDs and order snapshots through the services from 045.
- **Apply and track.** Explicit confirmation applies eligible rows from the reviewed snapshot. Pending and invalid rows stay out of the applied set. Revalidate rows changed since preview and return conflicts for review. Repeated confirmation or retries must not duplicate hotels or runs. Show progress, final counts and actionable failure reasons in recent import history, including after reload. Share the hotel import and review logic with the operator entry point from 045.

## 4. Scope

The deliverable covers the admin page, navigation and hotel admin APIs required by that page. Public hotel pages, room booking and new data providers have separate product dependencies. The city catalog continues to own city creation and editing.

## 5. Decisions and blockers

045 supplies the hotel identity, source input and review contract. Exercise this page with a representative fixture in that contract's format. The development acceptance run can be completed offline.

## 6. Verification bar

- In Persian and English, an admin can reach Hotels, create and find a manual hotel, select its city, then edit its address. An agency-only account cannot open the management workspace or call the hotel admin API directly.
- Preview a fixture containing a new hotel, an existing imported hotel with an admin correction, a duplicate candidate, an ambiguous city and an invalid row. Verify counts, row reasons and zero catalog writes on preview or cancel.
- Resolve a city and a duplicate through the page, leave one row pending, then confirm. Verify the eligible rows in the catalog API, retention of the manual correction, and the linked tour option's original ID. A concurrent edit between preview and confirmation is surfaced for review.
- Refresh during an import and see the same run. Exercise repeated confirmation and a failed run followed by retry. Check the final counts and absence of duplicate records through the API.

## 7. Documentation impact

Document the dashboard entry point, review actions and import history alongside the hotel catalog contract when implemented. Update the supply state if operator readiness changes.
