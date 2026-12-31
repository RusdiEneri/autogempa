import axios from "axios";

export const BMKG_CDN_BASE_URL = "https://cdn.bmkg.go.id";
export const BMKG_DATA_URL = "https://www.bmkg.go.id/publik/gempa";
export const BMKG_DATA_URLS = [
  BMKG_DATA_URL,
  "https://data.bmkg.go.id/DataMKG/TEWS/autogempa.json",
  `${BMKG_CDN_BASE_URL}/datagempa.json`,
];
export const BMKG_HEADERS = {
  "User-Agent": "AutoGempa/2.0 (+https://github.com/RusdiEneri/autogempa)",
  Accept: "application/json",
  "Cache-Control": "no-cache",
};
const BULAN_ID = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const text = (value) => {
  const cleaned = String(value ?? "").trim();
  return !cleaned || cleaned === "-" || cleaned.toLowerCase() === "none"
    ? null
    : cleaned;
};

export function buildShakemapUrl(shakemap) {
  const filename = text(shakemap)?.replace(/^\/+/, "");
  if (!filename || !/^\d{14}\.mmi\.jpg$/i.test(filename)) return null;
  return `${BMKG_CDN_BASE_URL}/${filename}`;
}

function formatTanggal(value) {
  const raw = text(value);
  const match = raw?.match(
    /^(\d{1,2})[-/\s](\d{1,2}|[A-Za-z]{3})[-/\s](\d{2}|\d{4})$/,
  );
  if (!match) throw new Error("Tanggal gempa tidak valid");
  const month = /^\d+$/.test(match[2])
    ? Number(match[2]) - 1
    : BULAN_ID.findIndex(
        (name) => name.toLowerCase() === match[2].toLowerCase(),
      );
  const year =
    Number(match[3]) < 100 ? 2000 + Number(match[3]) : Number(match[3]);
  const day = Number(match[1]);
  const date = new Date(Date.UTC(year, month, day));
  if (
    month < 0 ||
    month > 11 ||
    date.getUTCDate() !== day ||
    date.getUTCMonth() !== month
  ) {
    throw new Error("Tanggal gempa tidak valid");
  }
  return `${String(day).padStart(2, "0")} ${BULAN_ID[month]} ${year}`;
}

function signedCoord(value, negative) {
  const match = text(value)?.match(/^(-?\d+(?:\.\d+)?)\s*([A-Za-z]+)?$/);
  if (!match) return NaN;
  return match[2]?.toUpperCase() === negative
    ? -Math.abs(Number(match[1]))
    : Number(match[1]);
}

export function eventTime(gempa) {
  const date = String(gempa.tanggal).match(/^(\d{2}) ([A-Za-z]{3}) (\d{4})$/);
  const time = String(gempa.jam).match(
    /^(\d{2}):(\d{2}):(\d{2})\s*(WIB|WITA|WIT)?$/i,
  );
  if (!date || !time) return NaN;
  const month = BULAN_ID.indexOf(date[2]);
  if (
    month < 0 ||
    Number(time[1]) > 23 ||
    Number(time[2]) > 59 ||
    Number(time[3]) > 59
  )
    return NaN;
  const offset = { WIB: 7, WITA: 8, WIT: 9 }[time[4]?.toUpperCase() || "WIB"];
  return Date.UTC(
    Number(date[3]),
    month,
    Number(date[1]),
    Number(time[1]) - offset,
    Number(time[2]),
    Number(time[3]),
  );
}

export function normalizeGempa(payload) {
  const standard = payload?.Infogempa?.gempa;
  const info = standard || payload?.info;
  if (!info || Array.isArray(info) || typeof info !== "object")
    throw new Error("Payload gempa tidak dikenali");
  const tanggal = formatTanggal(standard ? info.Tanggal : info.date);
  let jam = text(standard ? info.Jam : info.time)?.toUpperCase();
  if (jam && /^\d{2}:\d{2}:\d{2}$/.test(jam)) jam += " WIB";
  const magnitudeRaw = text(standard ? info.Magnitude : info.magnitude);
  const magnitude = Number(magnitudeRaw?.replace(",", "."));
  const wilayah = text(standard ? info.Wilayah : info.area);
  if (
    !magnitudeRaw ||
    !Number.isFinite(magnitude) ||
    magnitude < 0 ||
    magnitude > 10 ||
    !wilayah
  ) {
    throw new Error("Parameter gempa tidak lengkap atau tidak valid");
  }
  let lat, lon;
  const rawCoordinates = text(
    standard ? info.Coordinates : info.point?.coordinates,
  );
  if (rawCoordinates) {
    const parts = rawCoordinates.split(",").map((part) => part.trim());
    if (
      parts.length !== 2 ||
      parts.some((part) => !/^-?\d+(?:\.\d+)?$/.test(part))
    ) {
      throw new Error("Koordinat gempa tidak valid");
    }
    // Feed publik memakai lat,lon; feed CDN memakai lon,lat.
    if (standard) [lat, lon] = parts.map(Number);
    else [lon, lat] = parts.map(Number);
  } else {
    lat = signedCoord(standard ? info.Lintang : info.latitude, "LS");
    lon = signedCoord(standard ? info.Bujur : info.longitude, "BB");
  }
  if (
    !Number.isFinite(lat) ||
    !Number.isFinite(lon) ||
    Math.abs(lat) > 90 ||
    Math.abs(lon) > 180
  ) {
    throw new Error("Koordinat gempa tidak valid");
  }
  const shakemap =
    text(standard ? info.Shakemap : info.shakemap)?.replace(/^\/+/, "") || null;
  const shakemapUrl = buildShakemapUrl(shakemap);
  const gempa = {
    id: `${tanggal} ${jam}`,
    eventid: text(info.eventid),
    tanggal,
    jam,
    sent: text(standard ? info.DateTime : payload.sent),
    magnitude,
    wilayah,
    potensi: text(standard ? info.Potensi : info.potential) || "-",
    kedalaman: (text(standard ? info.Kedalaman : info.depth) || "-").replace(
      /\bKm\b/g,
      "km",
    ),
    koordinat: `${lat},${lon}`,
    lintang: text(standard ? info.Lintang : info.latitude),
    bujur: text(standard ? info.Bujur : info.longitude),
    subject: text(info.subject),
    instruction: text(info.instruction),
    dirasakan: text(standard ? info.Dirasakan : info.felt),
    shakemap: shakemapUrl ? shakemap : null,
    shakemapUrl,
  };
  if (!Number.isFinite(eventTime(gempa)))
    throw new Error("Waktu gempa tidak valid");
  return gempa;
}

const cooldowns = new WeakMap();

export async function fetchGempa({
  get = axios.get,
  wait = sleep,
  now = Date.now,
  budgetMs = 20000,
} = {}) {
  const deniedUntil = cooldowns.get(get) ?? new Map();
  cooldowns.set(get, deniedUntil);
  const deadline = now() + budgetMs;
  let candidates = BMKG_DATA_URLS.filter(
    (url) => !(deniedUntil.get(url) > now()),
  );
  if (!candidates.length) candidates = [...BMKG_DATA_URLS];
  const failures = new Set();
  for (let round = 0; round < 2 && candidates.length; round++) {
    const retry = [];
    let delay = 500;
    for (const url of candidates) {
      const remaining = deadline - now();
      if (remaining <= 0) break;
      let received = false;
      try {
        const response = await get(url, {
          timeout: Math.min(6000, remaining),
          signal: AbortSignal.timeout(remaining),
          headers: BMKG_HEADERS,
          maxContentLength: 1024 * 1024,
        });
        received = true;
        const gempa = normalizeGempa(response.data);
        deniedUntil.delete(url);
        console.log(`Sumber BMKG: ${url}`);
        return gempa;
      } catch (err) {
        const status = err.response?.status;
        if (status === 403) deniedUntil.set(url, now() + 300000);
        console.warn(
          `Fetch BMKG ${new URL(url).host}: ${status || err.code || "payload tidak valid"}`,
        );
        failures.add(
          status ? `HTTP ${status}` : received ? "payload" : "jaringan",
        );
        if (!received && (!status || status === 429 || status >= 500))
          retry.push(url);
        if (status === 429) {
          const raw = err.response.headers?.["retry-after"];
          const seconds = Number(raw);
          const retryMs = Number.isFinite(seconds)
            ? seconds * 1000
            : Date.parse(raw) - now();
          delay = Math.max(delay, Number.isFinite(retryMs) ? retryMs : 1000);
        }
      }
    }
    candidates = retry;
    if (round === 0 && candidates.length && delay < deadline - now())
      await wait(delay);
    else break;
  }
  throw new Error(
    `Semua sumber BMKG gagal; checkpoint tidak diubah. ${[...failures].join(", ") || "Batas waktu habis"}.`,
  );
}
