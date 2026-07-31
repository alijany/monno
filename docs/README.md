# Docs — start here

Entry point for any agent or human joining the project. The product: an Instagram-first
B2B suite for Iranian travel agencies on top of a structured tour engine — see
`product/overview.md` for the strategy, `product/mvp.md` for current scope.

## Read order for a new session

1. **The state file for the epic you're working on** — `e1-state.md` (tour engine,
   wrapped for MVP) or `e2-state.md` (Instagram suite, active). These are always
   current: status, next step, gotchas. Read them before anything else.
2. **`/CLAUDE.md`** — repo conventions. Key one: `pnpm --filter <app> lint` is the
   verification loop (tests are unstable; no need to run build).
3. **`product/mvp.md`** — what's in scope, the backlog IDs (E1-x, E2-x…), phases and
   gates. If a task isn't on its critical path, question it.
4. **The engine doc for your task** (see map below) — architecture and design decisions
   of record. Don't re-derive or re-litigate what's written there.

## Doc map — which file owns what

| Path | Owns | Language |
|---|---|---|
| `product/overview.md` | Vision, strategy, invariants, glossary | EN |
| `product/mvp.md` | **Scope + backlog** (single source of truth), phases, risks, open questions | EN |
| `e1-state.md` / `e2-state.md` | Living status per epic: what's done, what's next, gotchas | EN |
| `engine/e1-extraction-engine.md` | Website-extraction architecture (recipe DSL, executor, validation) | EN |
| `engine/e2-engagement-agent.md` | Instagram suite architecture (connector, policy kernel, planner, console) + Meta platform ground truth | EN |
| `engine/tour-variants-and-pricing.md` | Tour/variant (SKU) data-model design record | EN |
| `crawler/` | Generic crawler infrastructure that ships with the boilerplate (E1 builds on it) | EN |
| `discovery/agency-site-standards.md` | Acceptance bar for agency websites entering extraction | EN |
| `discovery/agency-web-presence-opportunity.md` | Parked product observation (agency web presence) | EN |
| `archive/` | Superseded Persian originals + discovery/history notes. **Provenance only — never plan work from these.** | FA |

## Conventions for maintaining these docs

- **State files are updated as work lands** — flip milestones, move "next" forward,
  append gotchas that would cost a fresh agent time. Terse. Once a milestone's gate is
  closed, collapse its evidence log to decisions + file pointers + gotchas.
- **Each fact has one home**: status → state file; design → engine doc; scope/backlog →
  `product/mvp.md`; strategy → `product/overview.md`. Cross-reference instead of
  duplicating.
- **Backlog IDs are stable.** Never renumber E1-x/E2-x items; descope by marking parked
  (🅿) in `product/mvp.md`.
- **Canonical docs are English.** Persian appears only in `archive/` and in
  product/UI strings.
- **Superseding a doc**: move it to `archive/` with a banner naming its successor
  (`git mv`, keep the filename), and fix all references — `grep -r` the old path.
