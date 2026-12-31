import axios from "axios";
import {
  BMKG_HEADERS,
  fetchGempa,
  normalizeGempa,
  eventTime,
} from "./fetchGempa.js";

export const LIST_FEEDS = [
  [
    "https://www.bmkg.go.id/publik/gempa/m5",
    "https://data.bmkg.go.id/DataMKG/TEWS/gempaterkini.json",
  ],
  [
    "https://www.bmkg.go.id/publik/gempa/dirasakan",
    "https://data.bmkg.go.id/DataMKG/TEWS/gempadirasakan.json",
  ],
];

export function normalizeList(payload) {
  const rows = payload?.Infogempa?.gempa;
  if (!Array.isArray(rows) || !rows.length)
    throw new Error("Daftar gempa tidak valid");
  const events = [];
  for (const row of rows) {
    try {
      events.push(normalizeGempa({ Infogempa: { gempa: row } }));
    } catch {
      console.warn("Satu baris feed BMKG tidak valid dan dilewati.");
    }
  }
  if (!events.length) throw new Error("Tidak ada baris gempa yang valid");
  return events;
}

const cooldowns = new WeakMap();

export async function fetchEvents({
  get = axios.get,
  latest = fetchGempa,
  now = Date.now,
} = {}) {
  const deniedUntil = cooldowns.get(get) ?? new Map();
  cooldowns.set(get, deniedUntil);
  const results = await Promise.allSettled([
    latest({ get, now }),
    ...LIST_FEEDS.map(async (urls) => {
      const available = urls.filter((url) => !(deniedUntil.get(url) > now()));
      for (const url of available.length ? available : urls) {
        try {
          const response = await get(url, {
            timeout: 5000,
            signal: AbortSignal.timeout(5000),
            maxContentLength: 1024 * 1024,
            headers: BMKG_HEADERS,
          });
          const list = normalizeList(response.data);
          deniedUntil.delete(url);
          return list;
        } catch (error) {
          if (error.response?.status === 403)
            deniedUntil.set(url, now() + 300000);
          console.warn(
            `Feed daftar ${new URL(url).pathname}: ${error.response?.status || error.code || "payload gagal"}`,
          );
        }
      }
      throw new Error("Feed daftar BMKG gagal");
    }),
  ]);
  const events = new Map();
  // Daftar memberi pemulihan kejadian; data tunggal diprioritaskan untuk detail terbaru.
  for (const result of [...results.slice(1), results[0]]) {
    if (result.status !== "fulfilled") continue;
    for (const event of Array.isArray(result.value)
      ? result.value
      : [result.value]) {
      events.set(event.id, { ...events.get(event.id), ...event });
    }
  }
  const failedFeeds = ["terbaru", "m5", "dirasakan"].filter(
    (_, index) => results[index].status === "rejected",
  );
  if (!events.size) {
    throw Object.assign(
      new Error("Semua sumber BMKG gagal; checkpoint tidak diubah."),
      { failedFeeds },
    );
  }
  return {
    events: [...events.values()].sort((a, b) => eventTime(a) - eventTime(b)),
    degraded: failedFeeds.length > 0,
    failedFeeds,
  };
}
