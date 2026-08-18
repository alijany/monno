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
| 1 | [List the agencies the caller belongs to, by name](agency-memberships-endpoint.md) | ready | — | none |
| 2 | [Let a member of several agencies choose which one they are working in](agency-context-switcher.md) | ready | — | none — needs #1 landed for agency names |
| 3 | [Make the shared Dropdown's custom trigger a real button](dropdown-trigger-accessibility.md) | ready | — | none — #2 removes the nav consumer, so land it after #2 to avoid re-touching `menu-items.tsx` |
| 4 | [Make the in-app notification the record, with SMS as an escalation](notification-in-app-record.md) | ready | — | none — shares `agency.module.ts` and `agency.member.service.ts` with #1 but touches different symbols; merge, do not serialize |
| 5 | [Tell an agency when its access, its website decision, or its first import changes](agency-lifecycle-notifications.md) | ready | — | needs #4 landed for `AgencyNotifier`; touches `agency.service.ts` and `tour.sink.ts`, which nothing else in the queue edits |
| 6 | [Show agencies what happened, not how it was delivered](notification-centre-rebuild.md) | ready | — | **#3** — it deletes that brief's last `renderButton` consumer, so #3 must land first or lose its verification bar. Needs #4 landed for `event`/`link` |

Briefs 1–3 come from the approved agency-selection design pass (2026-08-18) and close the
`e4-agency-shell.md` §6 row "Select among multiple agency memberships". Take them in order:
#2 renders the names #1 returns, and #3 is independent but cheapest once #2 has removed the
nav's use of the shared `Dropdown`.

Briefs 4–6 implement the notification contract decided on 2026-08-18 in
`docs/engine/notifications.md`, which closes the `e4-agency-shell.md` §6 row "Notification
model and delivery channels" and its §8 discovery item. #4 is the contract and unblocks
both others; #5 and #6 are then independent of each other — one is backend events, the
other the two in-app surfaces. #6 is the one queue collision worth watching: it deletes the
category filter that #3 exists to fix, so #3 goes first.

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
