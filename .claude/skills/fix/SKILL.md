---
name: fix
description: Diagnose and fix broken or incorrect behavior in this repository with root-cause evidence, a minimal coherent change, and regression verification. Use when the user reports a bug, failure, regression, or behavior that does not match expectations. Do not use for new features or an already-approved task brief.
---

# Fix broken behavior

## Diagnose before editing

Read the nearest app guide, reproduce or trace the reported behavior, and identify the root
cause rather than its symptom. State the diagnosis, evidence, and confidence before changing
code.

Check `docs/tasks/README.md` for an active or ready brief covering the same behavior. If one
exists, avoid a competing partial implementation: identify the overlap and either execute
the approved brief through `/task` or agree on a narrower urgent fix first.

Read an engine section only when the expected behavior is ambiguous or the proposed fix may
contradict a durable decision. Do not use engine docs as a bug log. When reproduction needs
missing state, stub it and follow `AGENTS.md`'s ban on irreversible outward verification.

## Fix the root cause

Make the smallest coherent change that removes the cause. Do not refactor, rename, or clean
up unrelated code on the way past. Stop and propose the approach before editing when the fix
changes a product contract, crosses a meaningful system boundary, or has uncertain blast
radius.

## Verify and document conditionally

Reproduce the original path end to end and check the closest regression surface by executing
or rendering. Run the owning app's normal verification from `AGENTS.md`.

Update project documentation only when the bug exposed a false durable fact, changed a
contract, changed milestone status, or created approved future work. Put approved larger
follow-up work through `/write-brief`; do not append root-cause or completion notes to an
engine doc by default.

Report the root cause, changed files, verification performed, and any bounded follow-up.
