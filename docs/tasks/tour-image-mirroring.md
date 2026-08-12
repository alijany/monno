# Task — Mirror tour images into our own storage

**Status:** not started · **Owner:** unassigned · **Written:** 2026-08-10
**Backlog:** E4-4 follow-up (`docs/product/mvp.md` §3) · **Design home:** `docs/engine/e4-agency-shell.md` §2.7
**Depends on:** nothing — E4-4 and its photo upload path shipped 2026-08-09.
**Blocks:** the planner's compose-from-tour (`docs/e2-state.md`, M5 deferred item 1).

A self-contained brief so this can be picked up cold. Everything below the line is
decided; what is *not* decided is listed in §6 and should be settled in the design phase,
not invented during implementation.

---

## 1. What the task is

Today a tour photo lives in one of two places depending on where the tour came from:

| Tour | Photos |
|---|---|
| Hand-entered by the agency | Uploaded to our object store (`tours/agency-{id}/…`) ✅ |
| Read from the agency's website | **Hotlinked** — `TourEntity.images` holds the agency's own URLs |

Make it one place: **every tour's photos live in our storage**, whatever produced the tour.
For crawled tours that means downloading each image once and re-using it afterwards — the
crawl must not re-fetch bytes it already has.

## 2. Why it matters (both reasons are real)

1. **The public listing currently depends on someone else's server.** If an agency's site
   goes down, blocks hotlinking, or renames a file, veravoy.com renders
   `TourImage`'s placeholder instead of the tour — on the page that exists to prove our
   data is live and correct.
2. **It is a hard prerequisite for compose-from-tour.** The planner publishes by handing
   Meta a URL that *Meta* fetches. An agency-hosted image URL is an immediate
   `media_unreachable` (`docs/engine/e2-engagement-agent.md` §8.1). The tour picker is
   otherwise unblocked and is the next E2 pickup, so this sits directly on its path.

## 3. The design already agreed (founder, 2026-08-10)

**Storage on `TourEntity`:**

- `images: string[]` — keeps its exact current shape and meaning (gallery order, cover
  first), but the URLs become **ours**. Nothing downstream changes: the public DTO, the
  public card and detail gallery, and the agency panel all keep reading it as-is.
- `imageSources` — **new JSON column**, `{ source, stored, hash }[]`. Provenance plus
  change detection. Empty/absent for hand-entered tours, which have no source.

Per-tour JSON rather than a table, per the "JSON until it needs querying" lean
(`docs/engine/e4-agency-shell.md`): nothing queries an image mapping at pilot scale.

**Sink flow, per tour, when the recipe emitted `images`:**

1. For each incoming source URL, if `imageSources` already has an entry with that exact
   `source`, reuse its `stored` — **no download**. This is the steady state and it must
   cost zero network.
2. Otherwise download it (timeout, size cap, MIME check), hash the bytes (`sha256`).
3. If an entry *on this tour* already has that hash, reuse its `stored` — the site renamed
   a file it had not changed. No second upload.
4. Otherwise upload and record a new entry.
5. Rebuild `images` from the mapped `stored` URLs, in source order.
6. Entries no longer referenced: best-effort delete from storage.
7. **A failed download never fails the crawl.** Keep whatever that tour already had, count
   the failure, and report it through `CrawlSinkResult.fieldHealth` — the same mechanism
   `destination.resolution` already uses, so drift shows up where the operator is already
   looking.

**Where the code goes:** `src/tour/tour.image-mirror.service.ts`, called by `TourSink`.
Split `TourAssetService.store(file, agencyId)` into a `storeBytes(buffer, mimetype,
agencyId)` core with the existing Multer wrapper on top, so the upload path and the mirror
path share one validation and one key layout. Mirrored objects use the same
`tours/agency-{id}/` folder — the delete-scoping rule in `TourAssetService.ownedKey`
then covers them unchanged.

## 4. In scope

- The `imageSources` column and its generated migration.
- `TourImageMirrorService` + the `storeBytes` refactor.
- Sink integration, including orphan cleanup and the `images.mirror` field-health entry.
- Docs: `e4-agency-shell.md` §2.7, `e1-state.md` (the sink now does network I/O — that is a
  gotcha for anyone debugging crawl duration), `product/mvp.md`.

## 5. Deferred — do not widen into these

| Deferred | Why |
|---|---|
| Hash dedup **across** tours or agencies | Needs a real table and a reference count; within one tour, JSON answers it |
| Backfilling tours that are no longer crawled | The next crawl mirrors everything still live; only abandoned tours keep hotlinks |
| Resizing / transcoding (`sharp`) | Same call the planner made: no native dependency until something is actually refused |
| A per-run download budget | See §6 — decide it with a real number, not a guess |
| Re-mirroring on a schedule (detecting a changed image at an unchanged URL) | Needs conditional GETs (ETag/Last-Modified). Only worth it if agencies actually overwrite files in place |

## 6. Open questions to settle in the design phase

- **First-crawl cost.** Mirroring puts network I/O in the crawl path. An agency with 200
  tours × 5 photos downloads 1000 files on the first run after deploy — slow, not broken
  (sequential, per-image timeout, failures isolated). Decide whether that needs a per-run
  budget *after* measuring one real agency, not before.
- **Hotlink-blocking sites.** Some agency sites refuse non-browser user agents for images.
  Does the mirror reuse `CHEERIO_HTTP_USER_AGENT`, or does an image fetch need its own
  headers? Check against a real pilot site (`namigasht`, `tukansafir`, `mahbantour` — all
  three recipes extract `images`).
- **Storage growth.** Nothing prunes objects for a deleted tour today. Out of scope here,
  but note it if the cleanup path makes it easy.

## 7. Verification bar

The environment cannot log in to the panel (SMS-OTP; reading a live code is blocked), so
authenticated paths are driven through the services with a throwaway
`NestFactory.createApplicationContext` harness that creates its own fixtures and deletes
them. See `e4-agency-shell.md` §7 for what previous slices did. This task must prove at
minimum:

- A crawl with images stores them and rewrites `images` to our URLs.
- **Re-running the same crawl performs zero downloads and zero uploads** — the whole point.
- A renamed URL with identical bytes reuses the stored object (hash path).
- A genuinely changed image uploads a new object and the old one is deleted.
- A failed download leaves the previous image in place and the crawl still succeeds.
- Hand-entered tours are untouched by any of it.

Assert stored objects against `S3_ENDPOINT` directly — `S3_DOMAIN` (`http://localhost/minio`)
is a public base that is **not** reachable from inside the container, which cost the last
slice two false failures.

---

## 8. Prompt to hand this to an agent

Paste this, with the file path, as the task:

> Read `docs/tasks/tour-image-mirroring.md` and implement it.
>
> Act as a senior product designer: think through the solution before any code.
>
> **Phase 1 — Solution design (no code).**
> - Analyse what the task accomplishes from the user's perspective.
> - **Name the closest existing precedent in this codebase and follow it** rather than
>   inventing a shape. (For this task: `TourAssetService` for storage,
>   `CheerioFetchClient` for outbound HTTP with retries, `upsertVariants` in `tour.sink.ts`
>   for merge-by-identity, `destination.resolution` for field health.)
> - **Trace the full lifecycle of every field you touch — who else writes it, and what
>   happens to your write afterwards.** This is not optional here: `images` is written by
>   the sink on every crawl, which is exactly why hand-entered photos are refused on
>   crawled tours today.
> - State risks and assumptions explicitly.
>
> **Phase 2 — Scoping decision.** Do NOT implement everything. Pick the highest-value
> vertical slice that proves the design, is demoable alone, and unblocks the rest. List IN
> vs DEFERRED with one line of reasoning each. **STOP and show me this before implementing.**
>
> **Phase 3 — Implement.** Edge cases handled, consistent with existing conventions, no
> placeholder-quality code. **Verify by executing, not by reading** — a throwaway harness
> that creates its own fixtures and deletes them is expected and encouraged; delete it
> before finishing. `pnpm --filter <app> lint` is the type-check + lint loop (tests are
> unstable; no need to run build).
>
> **Phase 4 — Documentation.** Record design decisions and their rationale, what was built,
> what was deferred and in what order, and open questions — in the docs files §4 names.
>
> Notes: the system is still in development, so if the existing structure should change to
> fit the new requirement better, propose it. **Simplicity is a first-class requirement.**

### Why the prompt says those extra things

The three additions to the base four-phase prompt each came from a specific miss on the
E4-4 slices, and each is cheap to keep:

- *"Name the closest precedent"* — the agency-scoped controller shape was found by grepping
  for `findByOwner`, not from any doc. Pattern-matching beats redesign.
- *"Trace the lifecycle"* — this is what surfaced that `tour.sink.ts` silently reverted the
  agency's capacity flip on every crawl. Nothing in the docs said so; only the write path did.
- *"Verify by executing"* — without it the honest report is "lint-clean", which would have
  hidden a broken headline feature.
