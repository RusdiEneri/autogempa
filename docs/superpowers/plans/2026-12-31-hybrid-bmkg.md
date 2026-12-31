# Hybrid BMKG Monitor Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make the always-on daemon the one-minute primary monitor and keep GitHub Actions as a short, observable fallback without accidental duplicate sends.

**Architecture:** Preserve the existing checkpoint and outbox model. Improve runtime status reporting and atomic status writes in Node, then configure the workflow to run one scheduled check and only allow intentional manual multi-check runs.

**Tech Stack:** Node.js 24 ESM, built-in `node:test`, GitHub Actions YAML, existing axios feeds.

**Spec:** `docs/superpowers/specs/2026-12-31-hybrid-bmkg-design.md`

## Global Constraints

- No new dependencies.
- Keep checkpoint and event ID compatibility.
- Scheduled Actions is a fallback, not a one-minute realtime service.
- Commit identity is `RusdiEneri`.

## Review Focus

- A failed BMKG or Discord check must leave a useful, credential-free status record and preserve pending state. Test: runtime status regression.
- A workflow push must not accidentally send Discord alerts. Test: workflow text assertions and actionlint.
- Scheduled jobs must not run a five-minute loop when one check is sufficient. Test: workflow `MAX_CHECKS` expression assertion.

---

### Task 1: Runtime status diagnostics

**Files:**
- Modify: `src/index.js`
- Test: `test/runtime.test.js`

**Interfaces:**
- `checkGempa()` keeps its current signature and returns the existing status fields plus `error: string | null`.
- `writeStatus(status)` writes JSON through a temporary file and rename.

- [ ] **Step 1:** Add a failing test asserting a failed check reports `ok: false` and the error message through `report`.
- [ ] **Step 2:** Run the focused test and verify it fails because `status.error` is absent.
- [ ] **Step 3:** Add safe error serialization and atomic status replacement.
- [ ] **Step 4:** Run the focused test and the full suite.
- [ ] **Step 5:** Commit as `fix: improve monitor failure status`.

### Task 2: Fallback workflow hardening

**Files:**
- Modify: `.github/workflows/bmkg.yml`
- Modify: `DEPLOYMENT.md`

**Interfaces:**
- Scheduled workflow runs exactly one check.
- Manual dispatch retains bounded 1..5 checks.
- Push events are not monitor triggers.

- [ ] **Step 1:** Assert the current workflow still has push trigger and scheduled five-check behavior.
- [ ] **Step 2:** Change triggers and `MAX_CHECKS` expression; keep server mode webhook disabled.
- [ ] **Step 3:** Update deployment guidance to describe schedule fallback accurately.
- [ ] **Step 4:** Run `actionlint` and full `npm test`.
- [ ] **Step 5:** Commit as `fix: harden hybrid monitor workflow`.

### Final verification

- [ ] Run `npm test`.
- [ ] Run `actionlint .github/workflows/bmkg.yml`.
- [ ] Inspect `git diff --check` and `git status`.
- [ ] Commit all work with `RusdiEneri` configured.


## Final scheduling decision

Use one scheduled check only when `MONITOR_MODE=server`. With no daemon, retain five scheduled checks targeting 60 seconds apart while the runner is active. This supersedes the original single-check proposal to avoid reducing coverage before a server is available. Push events run CI only. In server mode, Actions must not advance the delivery checkpoint. Handover is manual as described in DEPLOYMENT.md.
