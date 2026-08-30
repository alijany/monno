# Task — See and manage proxy upstreams from the admin dashboard

**Written:** 2026-08-29 · **Product backlog:** none
**Depends on:** `2026-08-29-xray-upstream-control.md` landed
**Source:** Founder-approved outbound-connectivity design, 2026-08-29; the panel-visibility
requirement is why upstreams are managed by the application at all

This brief is one approved, reviewable change. `docs/tasks/README.md` alone owns whether it
is queued or in the backlog. A `ready`/`decision-complete` brief has no unresolved choice;
unresolved choices make it `blocked`.

## 0. Working set

**Read:** `apps/pwa/AGENTS.md` for the fetcher, SWR and `DataView` pattern; the crawler
admin section named below; §3.5 and §3.6 of `2026-08-29-xray-upstream-control.md` for the
exact endpoint and status semantics. **Do not read:** core-api internals beyond that
endpoint contract, agency-facing dashboard domains, or `docs/archive/`.

**Files and precedents.**

```text
apps/pwa/src/app/[locale]/dashboard/crawler/
  the closest precedent in the repo: an admin-only operational section with the same
  shape as this one — copy its file layout and naming
    crawler.api.ts                     useSwrHelper / useSwrMutationHelper + fetchers
    crawler.types.ts                   response types
    crawler.component.status-pill.tsx  compact state badge
    crawler.component.target-row.tsx   row with per-item actions
    crawler.component.metrics-panel.tsx  live operational read-out
    crawler.component.add-target-modal.tsx  create-from-input modal
    page.tsx                           section composition
apps/pwa/src/components/dashboard/dashboard.constants.route-groups.tsx:91
  where /dashboard/crawler is registered; the new link goes beside it
apps/pwa/src/libs/api/api.util.fetcher.ts
apps/pwa/src/libs/api/api.hook.use-swr-helper.ts
  the shared fetchers and SWR helpers this section must use
```

**Task-specific invariants.**

- The API never returns a proxy URI. The panel therefore cannot display, re-export or
  round-trip one, and must not offer an "edit" affordance that implies it can.
- Per-upstream alive/latency does not exist in the API contract (measured; see the
  prerequisite brief §2). Render only `enabled`, current selection, traffic counters and
  `lastSelectedAt`. Do not derive or imply a health verdict the backend cannot support.
- This is a platform-admin surface, not an agency one: no agency scoping, and it must not
  appear in navigation for non-admin users.

## 1. Outcome

An operator opens the dashboard, sees every configured upstream with whether it is enabled,
which one is currently carrying traffic and how much each has carried, pastes a fresh
subscription list when configs die, and disables or removes dead ones — without opening a
terminal or editing a file on the server.

## 2. Evidence and reason

The founder rejected the file-provisioned approach specifically because upstream state is
invisible in the panel and every refresh is manual server work. This brief is the half of
that requirement the API cannot satisfy on its own.

Bulk paste is the feature that removes the manual work: providers hand out subscription
output as many URIs at once, and the import endpoint already parses many lines and reports
per-line results, so the UI must surface those results rather than a single success toast.

## 3. Decided behavior

**3.1 Route** `apps/pwa/src/app/[locale]/dashboard/proxies/`, registered in
`dashboard.constants.route-groups.tsx` beside the crawler entry and gated to admins the same
way that entry is.

**3.2 Files** mirror the crawler section: `proxy.api.ts`, `proxy.types.ts`,
`proxy.component.upstream-row.tsx`, `proxy.component.status-pill.tsx`,
`proxy.component.import-modal.tsx`, `page.tsx`. Async state renders through `DataView`, not
bespoke loading branches.

**3.3 List.** One row per upstream: remark, protocol, host:port, an enabled toggle, a
"selected" pill on the tag currently named by the balancer, formatted uplink/downlink, and
a relative `lastSelectedAt`. Format bytes and times with next-intl formatters — never
`toLocaleString('fa-IR')`. Poll the list on a modest interval so the selected pill tracks
reality; do not poll aggressively, the underlying reads shell out to a binary.

**3.4 Import modal.** A textarea taking raw subscription text, submitting to
`POST /proxies/import`, then rendering the per-line outcome — how many were added and which
lines failed with why. The modal stays open on partial failure so the operator can see which
lines to fix. Never echo a submitted URI back into the DOM after success.

**3.5 Row actions.** Enable/disable toggles inline. Delete asks for confirmation and states
that the upstream stops carrying traffic immediately. A "reconcile now" action sits at
section level, not per row.

**3.6 Empty and failure states.** With no upstreams, say plainly that all Instagram and
Telegram traffic will fail while the proxy mode requires one, and point at the import
action — an empty list is the state an operator most needs explained. If the API cannot
reach xray, show that as a section-level error rather than an empty list, because the two
mean opposite things.

**3.7 Localization.** Keys in `fa.json` first, then `en.json`, per the root guide.

## 4. Scope

**In:**

- The `dashboard/proxies` section, its components, types and API hooks.
- The navigation entry and its admin gating.
- `fa.json` then `en.json` keys for this section.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Any change to core-api | The endpoint contract is fixed by the prerequisite brief |
| Per-upstream latency charts or history | No health API to chart; deferred with the probing decision |
| Editing an upstream in place | The API has no such endpoint by design |
| Agency-facing visibility | Platform infrastructure; agencies never see it |

## 5. Decisions and blockers

None — this brief is decision-complete.

## 6. Verification bar

Render with Playwright per `.devcontainer/README.md`, in both locales, at mobile and desktop
widths, signed in as an admin:

- With three upstreams configured, the list shows three rows and exactly one "selected"
  pill, matching what `bi -json` reports on the server.
- Pasting a list containing one malformed line adds the valid ones and names the failing
  line; no URI text appears in the DOM afterwards.
- Toggling a row off removes its tag from `lso` on the server and the row reflects the new
  state without a manual refresh.
- The empty state renders its explanation, not a bare table.
- Stopping the sidecar surfaces a section-level error distinct from the empty state.
- The navigation entry is absent for a non-admin user, and direct navigation is refused.
- Persian renders RTL with correctly formatted byte and relative-time values.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | The engine section owning the outbound proxy control plane, if the operator workflow differs from what it describes |
| Milestone status, blocker, or next step | none |
| Product scope, priority, or gate | none |
