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
| 1 | `planner-compose-flow.md` | ready | — | 5 (`compose-modal.tsx`) |
| 2 | `planner-failed-post-recovery.md` | ready | — | 3 (`post-modal.tsx`) |
| 3 | `planner-calendar-readability.md` | ready | — | 2 (`post-modal.tsx`), 4 (`page.tsx`, `calendar.tsx`) |
| 4 | `planner-post-list-view.md` | blocked | 3 must land first | 3 (`page.tsx`, `calendar.tsx`) |
| 5 | `planner-image-pick-validation.md` | blocked | verified Meta constraints and server-reader decision (§5) | 1 (`compose-modal.tsx`) |
| 6 | `dashboard-mobile-bottom-nav.md` | blocked | founder approval of both five-item sets (§5) | — |

**Why this order.** 1 fixes the planner's default evening dead end and is frontend-only. 2
turns failed publishing from a misleading dead end into explicit recovery. 3 stabilizes and
clarifies the month board, producing the loading behavior and calendar hooks that 4 reuses.
4 becomes ready when 3 lands. 5 is prevention work but cannot honestly encode provider
limits until the current Meta contract is verified. 6 is independent and waits on a
product-priority answer.

All six briefs derive from the approved UX audit of `/dashboard/planner`, 2026-08-15; the
image finding was split into prevention and recovery because they have different blockers
and implementation surfaces.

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
