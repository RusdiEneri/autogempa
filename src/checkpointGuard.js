import { pathToFileURL } from "node:url";

export async function checkPreviousRun({
  request = fetch,
  token = process.env.GITHUB_TOKEN,
  repository = process.env.GITHUB_REPOSITORY,
  runId = process.env.GITHUB_RUN_ID,
  reconciledRun = process.env.RECONCILED_RUN_ID,
  runAttempt = process.env.GITHUB_RUN_ATTEMPT || "1",
} = {}) {
  if (!token || !repository || !runId)
    throw new Error("Konfigurasi pemeriksaan checkpoint tidak lengkap.");
  if (Number(runAttempt) > 1 && reconciledRun !== String(runId)) {
    throw new Error(`Run ${runId}: rekonsiliasi checkpoint sebelum mengulang run.`);
  }
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github+json",
  };
  const response = await request(
    `https://api.github.com/repos/${repository}/actions/workflows/bmkg.yml/runs?branch=main&per_page=100`,
    { headers, signal: AbortSignal.timeout(10000) },
  );
  if (!response.ok)
    throw new Error(`Riwayat workflow tidak dapat diperiksa: HTTP ${response.status}`);
  const payload = await response.json();
  if (!Array.isArray(payload.workflow_runs))
    throw new Error("Riwayat workflow tidak valid.");
  const previous = payload.workflow_runs
    .filter((run) => BigInt(run.id) < BigInt(runId) && run.head_branch === "main")
    .sort((a, b) => b.id - a.id)[0];
  if (previous && previous.conclusion !== "success") {
    const jobsResponse = await request(
      `https://api.github.com/repos/${repository}/actions/runs/${previous.id}/jobs?per_page=100`,
      { headers, signal: AbortSignal.timeout(10000) },
    );
    if (!jobsResponse.ok)
      throw new Error(`Detail run sebelumnya tidak dapat diperiksa: HTTP ${jobsResponse.status}`);
    const jobsPayload = await jobsResponse.json();
    const published = jobsPayload.jobs?.some((job) =>
      job.steps?.some(
        (step) =>
          step.name === "Verify checkpoint publication" &&
          step.conclusion === "success",
      ),
    );
    if (!published && reconciledRun !== String(previous.id)) {
      throw new Error(`Run ${previous.id}: periksa dan rekonsiliasi checkpoint sebelum mengirim webhook lagi.`);
    }
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    await checkPreviousRun();
  } catch (error) {
    console.error("Pengiriman ditahan:", error.message);
    process.exitCode = 1;
  }
}
