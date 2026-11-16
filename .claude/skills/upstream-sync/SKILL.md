---
name: upstream-sync
description: Move work between a derived project and the boilerplate it was created from. Use to land a generic change on the boilerplate first and merge it down, to audit a project for generic work that never reached the boilerplate and backport it, or to pull boilerplate updates into a project. Use when the user mentions the boilerplate, upstream, backporting, or syncing a derived project, or when `/task`, `/write-brief`, or `/fix` classifies work as boilerplate-first. Do not use for work that stays in one repository.
---

# Sync a project with its boilerplate

`AGENTS.md` §Boilerplate and derived projects owns the rule and the classification. This
skill owns the procedure. Three modes share one mechanism: the boilerplate and the project
share Git history, so work moves **up** by re-landing it on a boilerplate branch and
**down** by a real merge. Never cherry-pick or copy files downward; that forks the history
and makes every later merge more expensive.

## Orient

Run the status script from the project checkout:

```bash
bash .claude/skills/upstream-sync/scripts/upstream-status.sh
```

It fetches the `boilerplate` remote and reports how far the project is behind
`boilerplate/main`, which `main-<module>` branches it has adopted, the boilerplate-owned
files it changed, and the files it added. Exit code 2 means there is no `boilerplate`
remote: either the checkout is the boilerplate itself, where work simply lands on the
target branch, or the project has not wired the remote — ask for the URL rather than
guessing it.

Choose the mode from the request:

| Request | Mode |
|---|---|
| New generic work, classified before it is built | Land upstream first |
| "What did we build here that belongs in the boilerplate?" | Audit and backport |
| "Update this project from the boilerplate" | Pull down |

## Choose the target branch

- `boilerplate/main` — capability every derived project should have: auth, users, the
  dashboard shell, localization, shared UI and libs, Docker, provisioning, the agent
  harness.
- `boilerplate/main-<module>` — an optional capability a project opts into by merging that
  branch. Extend the existing module branch when the work belongs to it; propose a new one
  only for a capability that is self-contained and that some projects will not want.

A fix to a file `boilerplate/main` owns goes to `main` even when a module exposed the bug.

## Land upstream first

1. **Propose and wait.** State the classification, the target branch, and what stays in the
   project as an adapter. A push to the boilerplate reaches every derived project, so get
   the user's approval before creating the branch.
2. **Bring the project current.** If the status script shows the project behind the target,
   do *Pull down* first as its own commit. The feature branch is cut from the target's tip,
   so merging it later brings everything behind it too; do not hide that inside a feature
   merge.
3. **Work in a boilerplate worktree** outside the project checkout, so the project's
   working tree and running dev servers are untouched:

   ```bash
   git worktree add -b feat/<slug> <dir-outside-this-checkout> boilerplate/<target>
   ```

   Read that tree's `AGENTS.md` and app guides; they describe the boilerplate, not the
   project. The worktree shares this repository's remotes, so the `boilerplate` remote
   check still succeeds there: treat everything in it as boilerplate work. Run
   `pnpm install` there before linting.
4. **Build it as boilerplate code.** No product nouns, copy, entities, or docs. Where the
   project needs domain behavior, leave a seam the project fills — a provider, an injected
   option, a route group — following the closest existing boilerplate precedent. Update the
   boilerplate's own docs by ownership.
5. **Verify in the worktree** with the app-scoped lint, and at runtime where the worktree
   can be run. When it cannot, say so and carry the runtime check to step 7; never report
   boilerplate work as runtime-verified from the project's behavior before the merge.
6. **Publish with approval.** Commit on the feature branch. Pushing it and merging it into
   the target are separate outward steps; do each only when the user says to.
7. **Merge down.** In the project: `git fetch boilerplate`, then
   `git merge --no-ff boilerplate/<target>`. Resolve conflicts by keeping the boilerplate's
   version of shared code and re-applying the project's customization on top. Then add the
   project adapter, run the project's lint, and clear the task's verification bar here.
8. **Clean up.** Remove the worktree with `git worktree remove <dir>` once the branch is
   merged or pushed.

For a module branch, also merge `boilerplate/main` into it when it is behind, so projects
that adopt the module do not regress on core.

## Audit and backport

Use when generic work already landed in the project. Report first; change nothing until the
user picks candidates.

1. Run the status script and read its two lists.
   - **Boilerplate-owned files the project changed.** Diff each against the boilerplate.
     A bug fix or a generic improvement is a candidate. A product customization is not, but
     note it when the boilerplate could offer a seam that removes the need to edit the file.
   - **Files the project added.** Open the directories whose names carry no product noun.
     A candidate works unchanged for another product, or would after separating a thin
     product adapter.
2. Present a table: candidate, paths, target branch, what must be stripped or split, and
   the cost of leaving it (a file that keeps conflicting on every merge down costs more
   than an isolated new directory). Recommend an order; smallest and most conflict-prone
   first.
3. For each approved candidate, follow *Land upstream first* with these differences:
   - Seed the worktree from the project instead of writing from scratch:
     `git checkout <project-branch> -- <paths>` inside the boilerplate worktree, then
     remove every product reference before committing. Do not cherry-pick project commits
     that also touch product code.
   - Migrations do not travel as files. Generate a fresh boilerplate migration for the
     generic schema; when merging down, keep the project's already-applied migrations and
     drop the incoming one if the schema is already present.
   - The merge down will raise add/add conflicts on the backported paths. Take the
     boilerplate's version, then restore only what is truly project-specific as the
     adapter.
4. Record a candidate the user defers as a Backlog brief through `/write-brief`; do not
   keep a separate drift list.

## Pull down

1. Run the status script. Report what is behind on `main` and on each adopted module
   branch, with `git log --oneline HEAD..boilerplate/<branch>`.
2. Preview conflicts without touching the tree:
   `git merge-tree --write-tree --name-only HEAD boilerplate/<branch>`.
3. Merge `boilerplate/main` first, then each adopted module branch, on a branch off the
   project's default branch. Keep the boilerplate's version of shared code and re-apply
   project customization on top; never resolve by discarding an upstream fix.
4. Run `pnpm install` when the lockfile changed, both app lints, and any migration the
   merge brought. Report conflicts resolved and anything that needs the user's decision.

Adopting a module branch the project does not have yet is a product decision, not a sync;
ask before merging it.

## Report

State the mode, the target branch, each branch created with its commit and whether it is
pushed, what was merged where, verification run in each repository, and any outward step
still waiting for approval.
