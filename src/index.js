import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { MIN_MAGNITUDE, WEBHOOK_URL, RECOVERY_WINDOW } from "./config.js";
import { eventTime } from "./fetchGempa.js";
import { fetchEvents } from "./feeds.js";
import { dataPath, outputPath } from "./paths.js";
import { readState, writeState } from "./storage.js";
import { sendToDiscord } from "./notifier.js";
import { pushHistory, updateReadme } from "./readme.js";

function writeStatus(status) {
  fs.mkdirSync(dataPath("."), { recursive: true });
  const filename = dataPath("status.json");
  const temporary = `${filename}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(status, null, 2)}\n`);
  fs.renameSync(temporary, filename);
}

export async function checkGempa(options = {}) {
  const { read = readState, now = Date.now, report = writeStatus } = options;
  let state;
  let status;
  try {
    state = read();
    const readmeOnly =
      options.readmeOnly ?? process.env.MONITOR_README_ONLY === "true";
    status = await processEvents({
      ...options,
      state: readmeOnly ? structuredClone(state) : state,
      readmeOnly,
      ...(readmeOnly ? { write: () => {} } : {}),
    });
  } catch (error) {
    status = {
      checked_at: new Date(now()).toISOString(),
      ok: false,
      degraded: false,
      error: state ? "Checkpoint gagal disimpan" : "Checkpoint gagal dibaca",
      pending: state?.pending?.length ?? null,
      last_id: state?.last_id ?? null,
    };
    report(status);
    throw error;
  }
  const { failure, ...summary } = status;
  report(summary);
  console.log(JSON.stringify(summary));
  if (failure) throw failure;
  return summary;
}

async function processEvents({
  state,
  fetch = fetchEvents,
  write = writeState,
  notify = sendToDiscord,
  render = updateReadme,
  remember = pushHistory,
  threshold = MIN_MAGNITUDE,
  readmeOnly,
  webhookEnabled = Boolean(WEBHOOK_URL),
  now = Date.now,
  recoveryWindow = RECOVERY_WINDOW,
  deliveryBudgetMs = 20000,
}) {
  state.pending ||= [];
  const seen = new Set(state.seen_ids || [state.last_id].filter(Boolean));
  const previousTime =
    state.last_event_time ??
    (state.last_id
      ? eventTime({
          tanggal: state.last_id.split(" ").slice(0, 3).join(" "),
          jam: state.last_id.split(" ").slice(3).join(" "),
        })
      : NaN);
  let failure;
  let diagnostic = null;
  let failedFeeds = [];
  let persistenceError;
  const persist = () => {
    try {
      write(state);
    } catch (error) {
      persistenceError = error;
      throw error;
    }
  };
  let newest;
  const detected = [];
  let degraded = false;
  try {
    const result = await fetch();
    if (!result) throw new Error("Gagal mengambil data BMKG.");
    const batch = Array.isArray(result.events) ? result.events : [result];
    degraded = Boolean(result.degraded);
    failedFeeds = result.failedFeeds || [];
    const sorted = [
      ...new Map(batch.map((event) => [event.id, event])).values(),
    ].sort((a, b) => eventTime(a) - eventTime(b));
    const cutoff = Number.isFinite(state.scan_since)
      ? state.scan_since
      : Number.isFinite(previousTime)
        ? previousTime
        : eventTime(sorted.at(-1) || {});
    let dirty = false;
    for (const event of sorted) {
      const time = eventTime(event);
      if (!Number.isFinite(time)) throw new Error("Waktu gempa tidak valid");
      if (
        !seen.has(event.id) &&
        time >= cutoff &&
        time >= now() - recoveryWindow
      ) {
        seen.add(event.id);
        detected.push(event);
        if (
          !readmeOnly &&
          event.magnitude >= threshold &&
          !state.pending.some((item) => item.id === event.id)
        ) {
          state.pending.push(event);
        }
        dirty = true;
      }
      if (
        (!Number.isFinite(previousTime) || time >= previousTime) &&
        (!newest || time >= eventTime(newest))
      )
        newest = event;
    }
    if (newest && newest.id !== state.last_id) {
      state.last_id = newest.id;
      state.last_event_time = eventTime(newest);
      dirty = true;
    }
    if (!Number.isFinite(state.scan_since)) {
      state.scan_since = Number.isFinite(cutoff) ? cutoff : now();
      dirty = true;
    }
    if (dirty) {
      state.seen_ids = [...seen].slice(-2048);
      persist();
    }
  } catch (error) {
    failure = error;
    failedFeeds = error.failedFeeds || failedFeeds;
    diagnostic = "BMKG tidak dapat diakses";
  }

  if (persistenceError) throw persistenceError;

  // Setiap konfirmasi disimpan sebelum pesan berikutnya untuk memperkecil duplikasi saat restart.
  const deadline = now() + deliveryBudgetMs;
  if (!readmeOnly && !webhookEnabled) {
    diagnostic ||= "WEBHOOK_URL tidak diisi";
    failure ||= new Error("WEBHOOK_URL tidak diisi");
  } else if (!readmeOnly) {
    while (state.pending.length && now() < deadline) {
      const event = state.pending[0];
      let delivered = false;
      try {
        delivered = await notify(event, {
          budgetMs: Math.max(1, deadline - now()),
        });
      } catch {
        delivered = false;
      }
      if (!delivered) {
        diagnostic ||= "Webhook gagal";
        failure ||= new Error(
          "Webhook gagal; notifikasi tetap dalam antrean untuk pemeriksaan berikutnya.",
        );
        break;
      }
      state.pending.shift();
      persist();
    }
  }
  for (const event of detected) {
    try {
      remember(event);
    } catch (error) {
      diagnostic ||= "Riwayat gagal disimpan";
      failure ||= error;
    }
  }
  if (newest) {
    try {
      const readme = fs.existsSync(outputPath("README.md"))
        ? fs.readFileSync(outputPath("README.md"), "utf8")
        : "";
      if (
        detected.length > 0 ||
        state.rendered !== JSON.stringify(newest) ||
        !readme.includes(newest.tanggal) ||
        !readme.includes(newest.jam) ||
        (newest.shakemap &&
          (!fs.existsSync(outputPath("assets/shakemap.jpg")) ||
            !readme.includes("](assets/shakemap.jpg)")))
      ) {
        await render(newest);
        state.rendered = JSON.stringify(newest);
        persist();
      }
    } catch (error) {
      diagnostic ||= "README gagal diperbarui";
      failure ||= error;
    }
  }
  if (degraded) {
    diagnostic ||= "Sebagian feed BMKG gagal";
    failure ||= new Error(
      "Sebagian feed BMKG gagal; data yang tersedia sudah diproses, pemulihan belum lengkap.",
    );
  }
  if (!readmeOnly && state.pending.length) {
    diagnostic ||= "Antrean belum habis";
    failure ||= new Error(
      "Antrean belum habis; dilanjutkan pada pemeriksaan berikutnya.",
    );
  }
  return {
    failure,
    error: diagnostic,
    failed_feeds: failedFeeds,
    checked_at: new Date(now()).toISOString(),
    ok: !failure && !degraded && (readmeOnly || state.pending.length === 0),
    degraded,
    last_id: state.last_id,
    pending: state.pending.length,
    detected: detected.length,
  };
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const { withMonitorLock } = await import("./lock.js");
  try {
    await withMonitorLock(() => checkGempa());
  } catch (error) {
    console.error("Monitor gagal:", error.message);
    process.exitCode = 1;
  }
}
