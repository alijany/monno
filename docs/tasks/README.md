# Task briefs

Self-contained hand-offs for **approved work**. A brief exists so an agent can start cold,
finish one reviewable change, and leave durable documentation correct. It is deleted only
when its full acceptance bar is complete, so an unfinished brief remains the hand-off for
the next session.

`_TEMPLATE.md` is the format and is never deleted.

## Queue

Ordered by pick-up value. This table alone owns task state; do not duplicate status or owner
inside briefs.

- `ready` — approved, decision-complete, and safe to claim.
- `in-progress` — claimed by a session; other agents must not start it.
- `blocked` — not executable; `Blocked on` names the missing decision or dependency.

"Conflicts with" means concurrent work would edit the same component, symbol, or semantic
region. Merely touching the same translation file is not a conflict when keys are distinct.

| # | Brief | Status | Blocked on | Conflicts with |
|---|---|---|---|---|
| — | _(queue empty)_ | — | — | — |

The dashboard support channel landed on 2026-08-19: a signed-in member raises a
`support` inquiry from the navbar modal with identity derived server-side, the operator
inbox badges that kind distinctly, and the nav's hardcoded phone number moved into
`brand.config.ts` and the modal. Recorded in `docs/engine/e7-public-site.md` §2–§3.

The notification contract decided on 2026-08-18 in `docs/engine/notifications.md` is fully
landed as of 2026-08-19, closing the `e4-agency-shell.md` §6 row "Notification model and
delivery channels" and its §8 discovery item. The foundation (record-plus-escalation split,
typed events with links, `AgencyNotifier`), the backend half (activation, suspension, the
website decision and the first import all send typed events) and the in-app half (both
surfaces present the event rather than its delivery; the preferences screen is gone) landed
together.

The approved agency-selection design pass (2026-08-18) is fully landed: the memberships
endpoint and the shell's role/agency switcher closed the `e4-agency-shell.md` §6 row
"Select among multiple agency memberships" (recorded in §2.8), and the shared `Dropdown`'s
custom-trigger accessibility defect was fixed on 2026-08-19.

Every brief from the approved `/dashboard/planner` UX audit (2026-08-15) landed on
2026-08-16: the compose flow, calendar readability, the list view, failed-post recovery,
pick-time image validation, and the role-specific mobile bottom bar. Configuring
real-agency crawlers from website review landed on 2026-08-17 (`e4-agency-shell.md` §2.9).

## The loop

1. **Approve, then write.** Planning and audits remain review artifacts until the user
   approves a coherent change. `/write-brief` then creates an atomic brief from
   `_TEMPLATE.md` and adds its queue row.
2. **Select and check scope integrity.** `/task` selects an explicit brief, the existing
   `in-progress` brief for "continue", or the top `ready` brief when explicitly told to
   start the next task. The brief is already the slice. If it is contradictory,
   decision-incomplete, or too large for one quality pass, stop and propose a split or
   correction before implementation; do not silently choose a smaller subset.
3. **Claim.** After the integrity check passes, change a ready row to `in-progress` before
   editing code.
4. **Implement and verify the whole brief.** Its verification bar must be cleared by
   executing or rendering, not paraphrased from the diff.
5. **Update durable facts conditionally.** Update an engine doc only for a changed durable
   contract or decision, a state file only for changed status/blocker/next step, and product
   docs only for changed scope or priority. Do not record routine implementation history.
6. **Close atomically.** Delete the completed brief and its queue row together. If any
   acceptance criterion remains, keep the brief `in-progress` or replace it with approved
   successor briefs; never discard unfinished scope.

## What a brief owes its agent

- **Never restate what is already in context.** `CLAUDE.md` imports `AGENTS.md`, so every
  agent starts with the commands, the devcontainer and login flow, the verification rules
  and the cross-cutting invariants already loaded. Restating them wastes context and
  creates a second copy to go stale. Name paths and section titles instead.
- **Name the precedent, not the pattern.** "Follow `my-tours/page.tsx` for the filtered
  list" replaces *understand the codebase* with *read one file*. This is the single
  highest-leverage line in any brief.
- **Say what not to read**, and what not to build. The deferred table is the anti-scope-creep
  device: naming what to leave alone, with reasons, is what stops an agent improving things
  it was not asked to touch.
- **Be decision-complete when ready.** A `ready` brief contains no question that changes
  its prescribed behavior. Put unresolved decisions in the brief with a recommendation and
  mark its queue row `blocked`; move it to `ready` only after recording the answer.
- **State the bar as observable behavior.** "Zero day cells in the DOM 600ms after the
  click" can be proven; "works correctly" cannot.
- **Name true collisions.** Record shared components, symbols, migrations, or semantic
  regions. Do not serialize otherwise independent work merely because both add translation
  keys or update a broad index.
