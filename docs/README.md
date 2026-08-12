# Project documentation

Agent-facing entry point for Veravoy, an Instagram-first B2B suite for Iranian travel
agencies backed by structured tour data. Use this file to choose the smallest useful
working set; it is not a project history.

## Current position

The V1 reviewable core is built: public/compliance pages, the agency shell and onboarding,
website ingestion, agency-owned tour management, stored tour media, the first post-planner
slice, and comment-to-DM automation. Tour media is now reachable for compose-from-tour;
the remaining work there is the planner's tour-picker UI.

**Current development direction (2026-08-12): UX optimization and completion of the
fa/en localization pass.** Start with `engine/localization.md` and `apps/pwa/AGENTS.md`.
Do not reopen product architecture while doing copy, layout, bidi, formatting, or other
presentation work unless the existing contract makes the requested UX impossible.

The remaining Meta stage-1 proof is operational: publish once from a deployed environment
whose asset URLs Meta can reach, then record and submit the screencast. Business
Verification, reviewer credentials/SMS delivery, deployment, real contact addresses, and
legal review are founder-owned tracks, not reasons to add product workarounds.

Feature work after the optimization pass is routed from `e2-state.md`. The engagement
agent's inbound milestones remain gated on Meta publishing the app.

## Read only what the task needs

Always read the repository `AGENTS.md`, then the nearest app guide. Add documents from this
table; do not preload the entire docs tree.

| Task | Start with | Add only when needed |
|---|---|---|
| UX, copy, bidi, dates, numbers, translations | `engine/localization.md` | Owning screen's engine doc |
| Instagram planner, publishing, comments/DMs | `e2-state.md` | `engine/e2-engagement-agent.md` |
| Agency onboarding, profile, channels, own tours | `e2-state.md` | `engine/e4-agency-shell.md` |
| Crawling, recipes, validation, tour ingestion | `e1-state.md` | `engine/e1-extraction-engine.md`, crawler docs |
| Public tour/agency/legal pages | This file | `engine/e7-public-site.md`, `engine/localization.md` |
| Locations or destination resolution | Relevant engine doc | `engine/locations.md`, `engine/tour-destination-resolution.md` |
| Scope or priority decision | `product/mvp.md` | `product/overview.md` for strategy/invariants |
| Approved unstarted hand-off | Matching file in `tasks/` | Owning state and engine docs named by the brief |

If a task is local and the code plus app guide answer it, stop there. State files are
indexes into current work, not mandatory reading for every edit.

## Document ownership

| Path | Owns |
|---|---|
| `README.md` | Current direction, routing, and documentation rules |
| `e1-state.md`, `e2-state.md` | Current status, next executable work, blockers, costly gotchas |
| `product/overview.md` | Stable strategy, invariants, glossary |
| `product/mvp.md` | Authoritative scope, backlog IDs, phases, gates, live product questions |
| `engine/` | Durable architecture and decisions of record; one capability per file |
| `tasks/` | Self-contained briefs for approved, unstarted work only |
| `crawler/` | Reusable crawler architecture and developer procedures |
| `discovery/` | Research that informs a decision but is not current scope |
| `archive/` | Superseded provenance; never a planning source |

Canonical documents are English. Persian belongs in UI strings and archived source
material. User instructions and the current code win over stale prose; fix material
conflicts in the owning document as part of the task.

## Keep the system small

After a task lands, update documentation by ownership:

1. Update the state file only when status, the next step, a blocker, or a costly gotcha
   changed.
2. Update an engine document only for a durable contract or decision. Describe the final
   behavior and rationale; do not append a chronological implementation diary.
3. Update `product/mvp.md` only when scope, priority, a gate, or a stable backlog item's
   status changed.
4. Delete a completed task brief after folding any durable decision into its engine doc
   and status into its state/product home. Git history is the evidence trail.
5. Link to the owning fact instead of copying it. Prefer section names to line numbers,
   which drift immediately.

Before adding a new document, ask whether an existing state, product, engine, or app guide
already owns the fact. Create a task brief only when work is approved, unstarted, and too
large to pick up safely from the owning docs alone. Do not create meeting-note branches,
per-task completion reports, or duplicate “current status” sections.

When a state or engine file becomes hard to scan, replace closed-work narration with a
short outcome plus links to code and the owning decision. Preserve only evidence that
changes future implementation or verification.
