# Task — Prepare reproducible evidence for four-permission App Review

**Written:** 2026-09-07 · **Product backlog:** E2-M0 / E2-1 / E2-4 / E2-9 (`docs/product/mvp.md`)
**Revised:** 2026-10-30 — retained later activation evidence; not a no-Instagram launch gate.
**Depends on:** connection, publishing, comment workspace and manual inbox briefs; recorded contract findings
**Source:** Founder approval, 2026-09-07: prepare the agency product for four Instagram permissions through real publishing, comment management and manual messaging; preserve a useful product path to later AI/leads.

## 0. Working set

**Read:** `apps/core-api/AGENTS.md`, `apps/pwa/AGENTS.md`, `apps/pwa/DESIGN_LANGUAGE.md` shared foundations and dashboard sections, `docs/engine/e2-engagement-agent.md` §2026-09 review increment, and `docs/e2-state.md`; the user-saved [Permissions Reference snapshot](../discovery/meta-permissions-reference.html); `.devcontainer/README.md`; deployed public/legal routes
**Do not read:** `docs/archive/`, crawler internals, billing, or the future AI pipeline.

**Files and precedents.**

```text
docs/engine/e2-engagement-agent.md  owning review contract and evidence links
apps/pwa/src/app/[locale]/privacy/  actual data-use promises
apps/pwa/src/app/[locale]/data-deletion/  actual deletion instructions
apps/pwa/src/app/[locale]/terms/  service terms
apps/pwa/src/app/[locale]/for-agencies/  public feature claims
apps/core-api/src/auth/README.md  real reviewer login
apps/core-api/src/instagram/  connected account and live transports
```

**Task-specific invariants.**

- Request only implemented four-scope capabilities; do not claim Insights, AI or Human Agent.
- No customer or production-agency actions merely to film a demo.
- App Review acceptance and Business Verification are external outcomes, not software test results.

## 1. Outcome

The founder has a repeatable reviewer journey, accurate per-permission explanations and real recordings ready to submit, with unresolved operational requirements named.

## 2. Evidence and reason

Code completeness does not prove native Instagram delivery. The saved reference includes per-permission screencasts and a messaging cURL demonstration. Existing docs contain stale publication/inbox requirements.

## 3. Decided behavior

Prepare one coherent agency journey with separately addressable evidence for each permission: login/profile; image/caption/hashtag/scheduled feed publication; comment read/public reply/delete and keyword private reply; customer-initiated DM/manual response. Record both agency UI and native Instagram results. Include a redacted cURL example with placeholders for messaging as requested by the saved reference; tokens never appear in committed artifacts or footage.
Keep scripts, evidence references, required permission/access-level list and the resolved comments-review caveat in the engine review section. Use only a designated test agency/account. Capture rendered fa/en correctness; the reviewer walkthrough can be English. Verify reviewer login through the real deployed auth route with operationally supplied credentials/OTP delivery. Check privacy, terms, the existing email-based deletion instructions and actual data-removal handling for new comment/message records; confirm displayed contact details are real. If these are missing, record the specific owner/input and leave the package incomplete. The current product uses an instructions URL; do not introduce a callback requirement or claim a callback exists.
Fix only inaccurate submission text or feature claims in this task. A newly discovered functional defect returns to its owning task or a new approved brief. Prepare materials for founder submission; do not submit the app, change app mode, send credentials or contact Meta on the founder's behalf. Real publish/reply/delete/DM recording requires explicit authorization for the designated test actions. Business verification and access approval must be read from actual dashboard evidence, never inferred from token scopes.
Basic/publishing evidence may be prepared as soon as task 3 lands, but mark the four-permission package complete only after all required flows and reviewer-access prerequisites are real.

### Contract findings applied (2026-09-15)

Use the engine's source register and R1–R5 evidence gates. R5: comment update means hide/unhide in the endpoint reference; our approved first UI offers reply/delete, not text editing. Do not claim that this necessarily satisfies the saved screencast wording. Resolve any mandatory dashboard requirement with Meta or a separately approved scope amendment. R3 has live DM, echo and v25.0 comment-delivery evidence. Confirm R4 (mailbox operator and actual deletion handling) and permission approval independently. The saved HTML is tracked and unchanged; no dedicated deletion callback is claimed.

## 4. Scope

**In:**

- Per-permission use-case wording, numbered reproduction steps and evidence references.
- Rendered/API/native-platform checks and accurate public feature descriptions.

**Out:**

| Deferred | Why it stays out |
|---|---|
| Submission, Business Verification, permissions approval | Founder-owned dashboard actions |
| New product features to match generic examples | Must be independently justified and approved |
| Insights and Human Agent packets | Future capabilities, outside four-permission target |

## 5. Decisions and blockers

Depends on prior briefs plus deployed reviewer-access setup, test-account authorization and the resolved comments review requirement. Unknown external approval stays unknown.

## 6. Verification bar

- A reviewer can follow each script from login without developer tools, hidden bypass or seeded fake success.
- Each of four scopes maps to recorded real behavior; scopes in OAuth agree with dashboard request.
- Native posts/comments/messages match API IDs and UI states; no token or private customer data appears in evidence.
- An unresolved mandatory comment-edit requirement or missing real deletion/reviewer-login path prevents declaring the package ready.
- Check Markdown links and changed copy; run app lint if TSX/catalogs change. Do not report Meta approval unless actually received.

## 7. Documentation impact

| If this changes | Update |
|---|---|
| Durable behavior or rationale | `docs/engine/e2-engagement-agent.md`, review increment and owning connector/inbox section |
| Milestone or actual external blocker | `docs/e2-state.md`, Snapshot / Milestones / Next work |
| Changed approved scope | `docs/product/mvp.md` §2 / E2; implementation alone does not expand scope |
