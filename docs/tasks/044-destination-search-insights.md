# Task — Record destination searches and show admins what travelers pick

Filename: `044-destination-search-insights.md`.

**Written:** 2026-12-04 · **Product backlog:** none
**Depends on:** nothing. It measures whatever ranking is live, so it works before or after 043.
**Lands in:** this repository — see `AGENTS.md` §Boilerplate and derived projects
**Source:** user decision, 2026-12-04: log what travelers search for and which suggestion
they pick, so that ranking can be measured. The ranking itself is brief 043.

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`, `apps/pwa/AGENTS.md`, `docs/engine/locations.md`
§API surface, and the files below. **Do not read:** the resolver, the importer, the
crawler, or `docs/archive/`.

**Files and precedents.**

```text
apps/pwa/src/app/[locale]/tours/tours.component.destination-search.tsx   where a search session starts and ends
apps/core-api/src/locations/locations.controller.ts      public location endpoints; the new write sits beside them
apps/core-api/src/agency-inquiry/agency-inquiry.public.controller.ts     precedent for a throttled public write (@Throttle)
apps/core-api/src/locations/location-import.service.ts   precedent for a @Cron job in this module
apps/core-api/src/locations/locations.util.normalize.ts  normalizeLocationName: the stored form of a query
apps/pwa/src/app/[locale]/dashboard/locations/page.tsx   Cities page tabs; the report becomes a tab here
apps/pwa/src/app/[locale]/privacy/privacy.content.{fa,en}.tsx   §2 "If you are a site visitor" list; LEGAL_UPDATED_AT
```

**Task-specific invariants.**

- A search record holds no identity: no user, no IP address, no cookie or session id, no
  user agent. The request may carry a signed-in user's token; the endpoint ignores it.
- Recording must never affect searching. A failed or slow request is ignored silently: no
  toast, no retry, no console error, and the box behaves exactly as without it.
- One record per search *session* (defined in §3). Single keystrokes are never recorded.

## 1. Outcome

A platform admin can see what travelers type in the landing destination box, how often
they pick a suggestion, which places they pick and at what position, and which searches
found nothing. That shows whether the ranking works and which places or spellings are
missing.

## 2. Evidence and reason

- Nothing measures suggestion quality today. Clarity records clicks visually but not the
  query, the list shown or the chosen place, and the team cannot query it.
- Brief 043 changes the order. Without this record its effect can only be judged by
  trying queries by hand.
- The privacy page lists everything recorded about visitors (§2), so this needs a line there.

## 3. Decided behavior

**Search session (frontend).** A session starts when the box's debounced, non-empty query
first returns suggestions; an empty list counts. While it is open, the session keeps the
latest query and the list shown for it. It ends with exactly one outcome:

- `picked` — the visitor chose a suggestion. Record the place and its 0-based position in
  the list shown.
- `typed` — the box lost focus with text still in it and nothing picked, so the search
  stays a text search.
- `cleared` — the visitor emptied the box (clear button or deleting the text) without
  picking.

Editing the text after a pick starts no session until a new list is returned. Leaving
the page with a session open records nothing. The record is sent with the shared
`postFetcher`, without SWR mutation state.

**Endpoint.** `POST /locations/places/searches`, public, `@Throttle` 30 per minute per
client, answers 204. Body:

```text
query          string, 1–80 characters
results        array of { kind: 'city' | 'country', id: int }, at most 20, the list as shown
outcome        'picked' | 'typed' | 'cleared'
pickedIndex    int, required only when outcome = picked, and < results.length
locale         'fa' | 'en'
```

Invalid bodies get 400. Ids are not checked against the catalogue: the report shows a
place that no longer exists as removed.

**Storage.** A new entity `LocationSearchEntity` (table `location_searches`, extends
`BaseEntity`):

```text
normalized_query  text, normalizeLocationName(query); a query that normalizes to "" is not stored (still 204)
results           text[]   "city:12", "country:3" in shown order
outcome           enum     picked | typed | cleared
picked_index      int, nullable
locale            text
created_at        indexed
```

The raw query is not stored. A daily `@Cron` job deletes rows older than 180 days.

**Report.** A new tab on `/dashboard/locations`, «جست‌وجوها» / "Searches", after the
existing tabs. It is backed by `GET /locations/admin/searches`, platform admin only, and
covers the last 30 days:

- totals: searches, pick rate (picked ÷ all), share `typed`, share `cleared`;
- top 20 queries by count, each with count, pick rate, most-picked place (localized name)
  and average picked position, shown 1-based;
- top 20 queries whose list was empty, by count.

It is read-only, renders through `DataView`, and has an empty state for no searches yet.

**Privacy.** Add one item to the §2 visitor list in both `privacy.content.fa.tsx` and
`privacy.content.en.tsx`, and move `LEGAL_UPDATED_AT` to the landing date. English text:
"What you type in the destination search and which suggestion you choose — without your
name, account, or IP address — to improve search suggestions. Kept for 180 days." Write
the Persian to the same content in the page's existing register.

## 4. Scope

**In:**

- Migration and entity, public endpoint with DTO validation and throttle, retention job.
- Admin report endpoint and the Searches tab; messages in `fa.json` first, then `en.json`.
- Session tracking inside `DestinationSearch`, with no visual change.
- The privacy line in both languages and the updated date.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Ranking changes, priorities, pins | Brief 043 |
| Using the records to rank automatically (learning from clicks) | Needs data first; a later decision |
| Recording searches in the dashboard pickers (`CitySelect`) | Admin tools, not traveler search |
| Linking a search to the tour a visitor opens or asks about | Needs a visitor identifier this brief rules out |
| Date-range picker or CSV export in the report | Fixed 30 days answers the question for now |
| Clarity custom events | Not queryable by the team |

## 5. Decisions and blockers

None — this brief is decision-complete. Privacy wording, retention and the no-identity
rule are decided above (user, 2026-12-04).

## 6. Verification bar

Run against isolated data; never send real visitor data anywhere.

- In the landing box: typing several characters then picking a suggestion stores exactly
  one `picked` row with the right place key and index. Typing then leaving the box stores
  one `typed` row; clearing stores one `cleared` row. Typing alone stores nothing, and a
  query with no suggestions stores its empty `results` on `typed`/`cleared`.
- A stored row has no user, IP or session data, including when the visitor is signed in.
  The row holds the normalized query, not the raw text.
- Invalid bodies get 400: a query over 80 characters, more than 20 results, an unknown
  kind, or a missing or out-of-range `pickedIndex` on `picked`. More than 30 posts in a
  minute get 429.
- With the endpoint failing (simulate 500), searching and picking work unchanged and the
  console shows no error from it.
- Rows older than 180 days are deleted when the retention job runs; newer rows remain.
- With seeded rows, the report's totals, top queries, pick rates, most-picked place and
  average position match hand-computed values, and empty-result queries are listed. It
  answers 401 signed out and 403 for a non-admin.
- The Searches tab renders in fa and en, desktop and 375px wide, with its empty state.
- The privacy page shows the new item in both languages, and the updated date changed.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Search recording, retention or the report | `docs/engine/locations.md` §API surface (both endpoints) and a short note under §Managing cities on the Searches tab and the 180-day retention |
| Milestone status, blocker, or next step | none |
| Product scope, priority, or gate | none |
