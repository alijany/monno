# Project documentation

Agent-facing entry point for monno (مونو, formerly Veravoy), tour discovery and agency follow-up backed by
structured agency data. Use this file to choose the smallest useful
working set; it is not a project history.

The public domain is `monno.ir`. The brand identity, current mark and selected UX
references live in [`apps/pwa/DESIGN_LANGUAGE.md`](../apps/pwa/DESIGN_LANGUAGE.md).
The current contact addresses are `support@monno.ir` and `privacy@monno.ir`; confirm
their operation before launch. Older privacy-review evidence names the address used at
the time and does not establish that the new mailbox is ready.

## Current position

**Current approved direction (2026-10-30): launch without direct Instagram access.**
The product loop is consented website ingestion → reliable public tour discovery →
traveler request to its owning agency → explicit staff acceptance and manual follow-up.
Agency staff can also capture enquiries manually. Instagram feature demand is collected
separately; production activation requires sufficient concrete demand reviewed by the
founder and the relevant Meta approval. That approval does not gate the current launch.

Built: agency onboarding/membership, own-tour management, deterministic HTTP extraction,
validation/versioning, mirrored tour media, crawl health/change history and public tour
discovery, shared HTTP correctness/recovery/freshness hardening, and default-off Instagram
availability across API, workers and UI, Instagram feature-demand capture, manual
leads/follow-up/reference and public traveler intake. Approved but not built: basic reports. The existing platform inquiry form serves demo/support,
not traveler-to-agency requests. The Instagram core remains implemented, not removed.

Scope and launch gates: `product/mvp.md`. Strategy: `product/overview.md`. Current supply
status: `e1-state.md`; agency/Instagram and launch status: `e2-state.md`. `tasks/README.md`
alone owns order/readiness and the stable numbered brief filenames. Lead detail supplies
the first read-only tour reference; the Instagram inbox reuses it in a later increment.

The 2026-09-05 inbound findings in `e2-state.md` supersede the old publication-only gate:
the test account now has comments/messages subscriptions established by the 2026-09-15
probe. OAuth now records the documented grant evidence, establishes and reads back
per-account subscriptions, and exposes per-capability health. A fresh authorized-account
reconnect on 2026-09-19 verified the live grant response, token identity and both
subscriptions; publishing, comments and messages all reported ready. Business
Verification, reviewer access and real deployed evidence remain separate operational
tracks. The deployed planner publish proof completed on 2026-09-21, and the planner-owned
comment workspace has live Graph private-reply/public-reply/delete evidence plus localized
runtime validation; native private-message receipt was confirmed. The manual-DM slice is
implemented; its live authorized-send/native-receipt proof remains outstanding.

## Read only what the task needs

Always read the repository `AGENTS.md`, then the nearest app guide. Add documents from this
table; do not preload the entire docs tree.

When an approved or in-progress brief exists, its row overrides the domain rows below:
read the queue and brief first, then only the additional sources the brief names.

| Task | Start with | Add only when needed |
|---|---|---|
| UX, copy, bidi, dates, numbers, translations | `engine/localization.md` | Owning screen's engine doc |
| Instagram planner, publishing, comments/DMs | `e2-state.md` | `engine/e2-engagement-agent.md` |
| Agency onboarding, profile, channels, own tours | `e2-state.md` | `engine/e4-agency-shell.md` |
| Notifications: which events alert, recipients, channels | `engine/notifications.md` | `engine/e4-agency-shell.md` for the agency surfaces |
| Agency subscriptions, entitlements, usage metering, invoice calculation | `engine/subscription-billing.md` | `product/mvp.md` for scope and priority |
| Payment collection, providers, manual receipts, refunds, reconciliation | `engine/payments-and-money-movement.md` | `engine/subscription-billing.md` for invoice and subscription effects |
| Crawling, recipes, validation, tour ingestion | `e1-state.md` | `engine/e1-extraction-engine.md`, crawler docs |
| Public tour/agency/legal pages | This file | `engine/e7-public-site.md`, `engine/localization.md` |
| Locations or destination resolution | Relevant engine doc | `engine/locations.md`, `engine/tour-destination-resolution.md` |
| Launch, scope or priority decision | `product/mvp.md` | `product/overview.md` for strategy/invariants |
| Partner tour sales: partners, offers, storefronts, attribution | `engine/partner-sales.md`; flowchart of instant checkout and the booking path in `engine/instant-checkout-flow.fa.html` (Persian) | [Partner Tour Sales](discovery/partner-tour-sales.md) for requirements, checkout disclosures and international references; `product/mvp.md` for launch scope |
| Traveler tour requests and agency intake | `engine/e7-public-site.md` §Traveler requests | `engine/e2-engagement-agent.md` for manual lead acceptance/activity |
| Production Instagram availability or feature-demand evidence | `engine/e4-agency-shell.md` §2026-10 launch availability | `product/mvp.md` for activation gates |
| Approved or in-progress hand-off | `tasks/README.md` for the queue and backlog, then the brief | Only the app/code/docs paths named by the brief |
| Starting or handing off a session | The matching skill below | The active brief, if one exists |
| Reviewing recurring agent friction or agent-facing structure | `agent-harness-review` skill | `agent-friction-log.md` and only the evidence named there |

If a task is local and the code plus app guide answer it, stop there. State files are
indexes into current work, not mandatory reading for every edit.

## How work is handed to an agent

Each way of working is a skill in `.claude/skills/`, invoked by name. The skill owns the
procedure; this table is only the map.

| Situation | Skill |
|---|---|
| Implement, resume, or start the next approved task | `/task` |
| Diagnose and fix broken behavior | `/fix` |
| Turn an approved decision or finding into a hand-off | `/write-brief` |
| Land generic work on the boilerplate, backport it, or pull boilerplate updates | `/upstream-sync` |
| Audit or redesign a user-facing surface | `/design-ux-ui-copy` |
| Create, modify, or review search-facing public pages | `/seo` |

Planning is conversational until the user approves it. After approval, `/write-brief`
creates the durable hand-off; `/task` executes it. `/task` also owns "continue" and "start
the next ready brief": those are source-selection modes, not different implementation
procedures. Asking "what is next?" is read-only unless the user also says to start it.

Resolve working context in this order:

1. An explicit user-named brief or task.
2. The queue and active brief for "next" or "continue".
3. The nearest app guide and relevant code.
4. A state file when current status, priority, or a blocker matters.
5. An engine document only when the brief names it or a durable contract or decision is in
   question.

No skill or brief should restate `AGENTS.md`: `CLAUDE.md` imports it before the first tool
call. The skills are plain Markdown — for a tool that does not read `.claude/skills/`,
point it at the relevant `SKILL.md`.

## Document ownership

| Path | Owns |
|---|---|
| `README.md` | Current direction, routing, and documentation rules |
| `e1-state.md`, `e2-state.md` | Current status, next executable work, blockers, costly gotchas |
| `product/overview.md` | Stable strategy, invariants, glossary |
| `product/mvp.md` | Authoritative scope, backlog IDs, phases, gates, live product questions |
| `engine/` | Durable architecture and decisions of record; one capability per file |
| `tasks/` | Atomic briefs for approved work; `README.md` alone owns queue and backlog state and `_TEMPLATE.md` owns the format |
| `.claude/skills/` (repo root) | Procedures: design, brief authoring, task execution, bug fixing, boilerplate sync, and agent-harness review |
| `agent-friction-log.md` | Significant observed execution friction; evidence, not an improvement backlog |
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
4. Delete a completed task brief and its queue row only after every acceptance criterion is
   complete. If work remains, keep or split the brief; never delete a partly completed scope.
5. Link to the owning fact instead of copying it. Prefer section names to line numbers,
   which drift immediately. Never restate what `AGENTS.md` already says — `CLAUDE.md`
   imports it, so it is in every agent's context before the first tool call.
6. Put a workflow correction where it is enforced: a universal rule in `AGENTS.md`, a
   hand-off rule in `tasks/_TEMPLATE.md`, or a procedure in the owning skill. Do not create
   a separate workflow diary.

Before adding a new document, ask whether an existing state, product, engine, or app guide
already owns the fact. Create a task brief only when work is approved and needs a durable
cold-session hand-off; execute routine local work directly. Do not create meeting-note
branches, per-task completion reports, or duplicate “current status” sections.

When a state or engine file becomes hard to scan, replace closed-work narration with a
short outcome plus links to code and the owning decision. Preserve only evidence that
changes future implementation or verification.
