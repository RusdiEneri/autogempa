import assert from "node:assert/strict";
import { test } from "node:test";
import { checkPreviousRun } from "../src/checkpointGuard.js";

const run = (id, conclusion) => ({ id, conclusion, status: "completed", head_branch: "main" });
const request = (runs) => async (url) => ({
  ok: true,
  json: async () => url.includes('/jobs') ? { jobs: [] } : { workflow_runs: runs },
});
const options = { token: "test-token", repository: "owner/repo", runId: "30" };

test("previous failed run blocks webhook execution until explicitly reconciled", async () => {
  await assert.rejects(checkPreviousRun({ ...options, request: request([run(30, null), run(29, "failure")]) }), /29.*checkpoint/);
});

test("successful previous run and first deployment may proceed", async () => {
  for (const runs of [[], [run(30, null), run(29, "success")]]) {
    await checkPreviousRun({ ...options, request: request(runs) });
  }
});

test("reconciliation approval must identify the exact previous failed run", async () => {
  const input = { ...options, request: request([run(29, "failure")]) };
  await assert.rejects(checkPreviousRun({ ...input, reconciledRun: "28" }), /checkpoint/);
  await checkPreviousRun({ ...input, reconciledRun: "29" });
});

test("rerunning the same job requires checkpoint reconciliation", async () => {
  await assert.rejects(checkPreviousRun({ ...options, runAttempt: "2", request: request([]) }), /rekonsiliasi checkpoint/);
  await checkPreviousRun({ ...options, runAttempt: "2", reconciledRun: "30", request: request([]) });
});

test("ordinary network failure retries automatically after verified checkpoint publication", async () => {
  await checkPreviousRun({
    ...options,
    request: async (url) => ({
      ok: true,
      json: async () => url.includes('/jobs')
        ? { jobs: [{ steps: [
            { name: "Run BMKG Monitor", conclusion: "failure" },
            { name: "Verify checkpoint publication", conclusion: "success" },
          ] }] }
        : { workflow_runs: [run(29, "failure")] },
    }),
  });
});

test("unavailable run history fails closed without exposing the token", async () => {
  await assert.rejects(checkPreviousRun({ ...options, request: async () => ({ ok: false, status: 403 }) }), /HTTP 403/);
});
