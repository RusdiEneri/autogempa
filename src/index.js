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
  fs.writeFileSync(dataPath("status.json"), JSON.stringify(status, null, 2));
}

export async function checkGempa({
  fetch = fetchEvents,
  read = readState,
  write = writeState,
  notify = sendToDiscord,
  render = updateReadme,
  remember = pushHistory,
  threshold = MIN_MAGNITUDE,
  webhookEnabled = Boolean(WEBHOOK_URL),
  now = Date.now,
  recoveryWindow = RECOVERY_WINDOW,
  deliveryBudgetMs = 20000,
  report = writeStatus,
} = {}) {
  const state = read();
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
          webhookEnabled &&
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
  }

  if (persistenceError) throw persistenceError;

  // Setiap konfirmasi disimpan sebelum pesan berikutnya untuk memperkecil duplikasi saat restart.
  const deadline = now() + deliveryBudgetMs;
  if (webhookEnabled) {
    while (state.pending.length && now() < deadline) {
      const event = state.pending[0];
      if (!(await notify(event, { budgetMs: Math.max(1, deadline - now()) }))) {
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
      failure ||= error;
    }
  }
  if (newest) {
    try {
      const readme = fs.existsSync(outputPath("README.md"))
        ? fs.readFileSync(outputPath("README.md"), "utf8")
        : "";
      if (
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
      failure ||= error;
    }
  }
  const status = {
    checked_at: new Date(now()).toISOString(),
    ok:
      !failure && !degraded && (!webhookEnabled || state.pending.length === 0),
    degraded,
    last_id: state.last_id,
    pending: state.pending.length,
    detected: detected.length,
  };
  report(status);
  console.log(JSON.stringify(status));
  if (failure) throw failure;
  if (degraded)
    throw new Error(
      "Sebagian feed BMKG gagal; data yang tersedia sudah diproses, pemulihan belum lengkap.",
    );
  return status;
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
