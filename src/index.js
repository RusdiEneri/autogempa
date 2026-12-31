import fs from "node:fs";
import { pathToFileURL } from "node:url";
import { MIN_MAGNITUDE, WEBHOOK_URL } from "./config.js";
import { eventTime, fetchGempa } from "./fetchGempa.js";
import { readState, writeState } from "./storage.js";
import { sendToDiscord } from "./notifier.js";
import { updateReadme } from "./readme.js";

export async function checkGempa({
  fetch = fetchGempa,
  read = readState,
  write = writeState,
  notify = sendToDiscord,
  render = updateReadme,
  threshold = MIN_MAGNITUDE,
  webhookEnabled = Boolean(WEBHOOK_URL),
} = {}) {
  const state = read();
  let failure;
  let gempa;
  try {
    gempa = await fetch();
    if (!gempa) throw new Error("Gagal mengambil data BMKG.");
  } catch (err) {
    failure = err;
  }

  if (gempa) {
    const previousTime =
      state.last_event_time ??
      (state.last_id
        ? eventTime({
            tanggal: state.last_id.split(" ").slice(0, 3).join(" "),
            jam: state.last_id.split(" ").slice(3).join(" "),
          })
        : NaN);
    const stale =
      gempa.id !== state.last_id &&
      Number.isFinite(previousTime) &&
      eventTime(gempa) <= previousTime;
    if (stale) {
      console.warn(
        "Sumber BMKG mengembalikan gempa lebih lama; checkpoint dipertahankan.",
      );
    } else if (gempa.id !== state.last_id) {
      state.last_id = gempa.id;
      state.last_event_time = eventTime(gempa);
      if (
        webhookEnabled &&
        gempa.magnitude >= threshold &&
        !state.pending.some((item) => item.id === gempa.id)
      ) {
        state.pending.push(gempa);
      }
      write(state);
      console.log(`Gempa baru: M${gempa.magnitude} - ${gempa.wilayah}`);
    }
    if (stale) gempa = null;
  }

  // Antrean disimpan sebelum pengiriman, lalu dihapus hanya setelah Discord mengonfirmasi.
  if (webhookEnabled && state.pending.length) {
    const pending = state.pending[0];
    if (await notify(pending)) {
      state.pending.shift();
      write(state);
    } else {
      failure ||= new Error(
        "Webhook gagal; notifikasi tetap dalam antrean untuk pemeriksaan berikutnya.",
      );
    }
  }

  // Notifikasi tidak menunggu unduhan shakemap.
  if (gempa) {
    try {
      const readme = fs.existsSync("README.md")
        ? fs.readFileSync("README.md", "utf8")
        : "";
      const needsRender =
        state.rendered !== JSON.stringify(gempa) ||
        !readme.includes(gempa.tanggal) ||
        !readme.includes(gempa.jam) ||
        (Boolean(gempa.shakemap) &&
          (!fs.existsSync("assets/shakemap.jpg") ||
            !readme.includes("](assets/shakemap.jpg)")));
      if (needsRender) {
        await render(gempa);
        state.rendered = JSON.stringify(gempa);
        write(state);
      } else {
        console.log("Tidak ada perubahan gempa.");
      }
    } catch (err) {
      failure ||= err;
    }
  }
  if (failure) throw failure;
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  console.log("BMKG Monitor started...");
  try {
    await checkGempa();
    console.log("BMKG Monitor finished.");
  } catch (err) {
    console.error("Monitor gagal:", err.message);
    process.exitCode = 1;
  }
}
