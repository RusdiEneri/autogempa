# Actions Delivery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Deploy the existing queue and workflow fixes to main and verify one controlled production check.

**Architecture:** Keep GitHub Actions as the only Discord sender. Promote the reviewed branch normally, then dispatch one check using the repository's existing secrets and persistent checkpoint. Do not reset state or add a second scheduler.

**Tech Stack:** Node.js ESM, node:test, Git, GitHub Actions, actionlint.

**Spec:** `docs/superpowers/specs/2026-12-31-actions-delivery-design.md`

## Global Constraints

- No force push, credential output, webhook secret changes, checkpoint resets, or full-history replay.
- GitHub Actions scheduling is not a real-time guarantee.
- Stop before dispatch if MONITOR_MODE cannot be verified or a conflicting sender is found.
- New product code requires a reproduced defect and a failing regression test first.

## Review Focus

- Missing WEBHOOK_URL: qualifying events must remain pending and the check must fail visibly.
- README-only mode: must not advance the delivery checkpoint or send Discord notifications.
- Discord failure: queue must survive restart and retry without normal duplicate delivery.
- Concurrent main changes: normal fast-forward or explicit conflict resolution only; never overwrite a newer checkpoint.
- Production evidence: distinguish job success from explicit delivery confirmation and public README updates.

---

### Task 1: Verify and review the existing fixes

**Files:** Read `src/index.js`, `src/feeds.js`, `src/fetchGempa.js`, `.github/workflows/bmkg.yml`, and `test/*.test.js`. No product edits planned.

**Interfaces:** Existing `checkGempa(options = {})` persists pending events before delivery and renders independently of webhook failure.

- [x] Run `npm test`; require all tests to pass, including missing-webhook, README-only isolation, and retry cases.
- [x] Run `actionlint .github/workflows/bmkg.yml .github/workflows/ci.yml`; require exit code zero.
- [x] Obtain an independent review of `origin/main..HEAD`, focused on the five failure modes above; resolve blockers with regression tests before deployment.

Review repair pass: add regression coverage for delivery-budget exhaustion, stale README-only feed responses, late history recovery, and failed-run checkpoint reconciliation. `src/index.js` now rejects unfinished delivery and renders on recovered history; `src/readme.js` retains the newest history event as the publication head. `src/checkpointGuard.js` and the workflow block sending after unconfirmed checkpoint publication. A completed publication marker permits ordinary network retries. Update `DEPLOYMENT.md` with the manual recovery procedure.

### Task 2: Promote the verified branch

**Files:** Existing branch changes plus the two design/plan documents from this task.

**Interfaces:** GitHub default branch `main`; repository variable `MONITOR_MODE`; existing Actions secrets (names only).

- [ ] Verify authenticated repository access without printing tokens; inspect MONITOR_MODE and names of required secrets only.
- [ ] Confirm Actions is the selected sender, WEBHOOK_URL and COMMIT_SIGNING_KEY exist, and MONITOR_MODE is not server. Clear server mode only under the approved Actions-only deployment.
- [ ] Fetch origin and inspect divergence. Preserve any newer production checkpoint; stop on conflicts.
- [ ] Commit only the approved documentation and any necessary reviewed fixes by explicit path.
- [ ] Push the reviewed branch normally to main (no force), then verify the remote SHA contains the queue and workflow fixes.

### Task 3: Run and verify one production check

**Files:** Runtime-generated `README.md`, `assets/shakemap.jpg`, `data/history.json`, and `data/last.json` on main.

**Interfaces:** GitHub workflow_dispatch for `bmkg.yml` with `ref: main`, `inputs: {checks: "1"}`.

- [ ] Dispatch exactly one production workflow after promotion and identify its run ID.
- [ ] Wait via a supported completion mechanism, not a repeated polling loop; if unavailable, inspect once and report a still-running job honestly.
- [ ] Verify run conclusion and delivery logs (never print secrets), compare public README/event timestamp and remote checkpoint, and confirm pending is zero after successful notification.
- [ ] Report exact production evidence and remaining scheduling limitations. Do not claim Discord receipt solely from a green job.
