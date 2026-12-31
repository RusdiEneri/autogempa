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

export async function fetchEvents({
  get = axios.get,
  latest = fetchGempa,
} = {}) {
  const results = await Promise.allSettled([
    latest({ get }),
    ...LIST_FEEDS.map(async (urls) => {
      for (const url of urls) {
        try {
          const response = await get(url, {
            timeout: 5000,
            signal: AbortSignal.timeout(5000),
            maxContentLength: 1024 * 1024,
            headers: BMKG_HEADERS,
          });
          return normalizeList(response.data);
        } catch (error) {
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
  if (!events.size)
    throw new Error("Semua sumber BMKG gagal; checkpoint tidak diubah.");
  const errors = results.filter(
    (result) => result.status === "rejected",
  ).length;
  return {
    events: [...events.values()].sort((a, b) => eventTime(a) - eventTime(b)),
    degraded: errors > 0,
  };
}
