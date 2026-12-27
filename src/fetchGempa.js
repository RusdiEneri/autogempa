import axios from "axios";

export const BMKG_CDN_BASE_URL = "https://cdn.bmkg.go.id";
export const BMKG_DATA_URL = `${BMKG_CDN_BASE_URL}/datagempa.json`;

export const BMKG_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (compatible; GempaMonitor/1.0; +https://github.com/)",
  Accept: "application/json",
  Referer: "https://www.bmkg.go.id/",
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

function sanitizeText(value) {
  const cleaned = String(value ?? "").trim();
  if (!cleaned || cleaned === "-" || cleaned.toLowerCase() === "none") {
    return null;
  }
  return cleaned;
}

export function buildShakemapUrl(shakemap) {
  const cleaned = sanitizeText(shakemap)?.replace(/^\/+/, "");
  if (!cleaned) return null;
  return `${BMKG_CDN_BASE_URL}/${cleaned}`;
}

function formatTanggal(rawDate) {
  const cleaned = sanitizeText(rawDate);
  if (!cleaned) return "-";

  // Format datagempa.json: "27-12-26" (DD-MM-YY) atau "27-12-2026" (DD-MM-YYYY)
  const numericMatch = cleaned.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{2}|\d{4})$/);
  if (numericMatch) {
    const day = numericMatch[1].padStart(2, "0");
    const monthIdx = Number.parseInt(numericMatch[2], 10) - 1;
    const rawYear = Number.parseInt(numericMatch[3], 10);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    if (monthIdx >= 0 && monthIdx < 12) {
      return `${day} ${BULAN_ID[monthIdx]} ${year}`;
    }
  }

  // Format alternatif: "27-Des-26"
  const textMatch = cleaned.match(
    /^(\d{1,2})[-/\s]([A-Za-z]{3})[-/\s](\d{2}|\d{4})$/
  );
  if (textMatch) {
    const day = textMatch[1].padStart(2, "0");
    const month =
      textMatch[2].charAt(0).toUpperCase() +
      textMatch[2].slice(1).toLowerCase();
    const rawYear = Number.parseInt(textMatch[3], 10);
    const year = rawYear < 100 ? 2000 + rawYear : rawYear;
    return `${day} ${month} ${year}`;
  }

  return cleaned;
}

function parseSignedCoord(raw, negativeDir) {
  const match = String(raw ?? "")
    .trim()
    .match(/^(-?\d+(?:\.\d+)?)\s*([A-Za-z]+)?$/);
  if (!match) return null;
  const num = Number.parseFloat(match[1]);
  if (!Number.isFinite(num)) return null;
  const dir = match[2]?.toUpperCase();
  if (dir === negativeDir) return String(-Math.abs(num));
  return String(num);
}

function normalizeCoordinates(info) {
  // Format datagempa.json: point.coordinates = "longitude,latitude" (contoh: "126.48,5.17")
  const rawPoint = sanitizeText(info.point?.coordinates);
  if (rawPoint && rawPoint.includes(",")) {
    const [rawLon, rawLat] = rawPoint.split(",").map((s) => s.trim());
    const lon = Number.parseFloat(rawLon);
    const lat = Number.parseFloat(rawLat);
    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      return `${rawLat},${rawLon}`;
    }
  }

  const lat = parseSignedCoord(info.latitude, "LS");
  const lon = parseSignedCoord(info.longitude, "BB");
  if (lat !== null && lon !== null) {
    return `${lat},${lon}`;
  }

  return rawPoint || "-";
}

function normalizeDepth(rawDepth) {
  const cleaned = sanitizeText(rawDepth);
  if (!cleaned) return "-";
  return cleaned.replace(/\bKm\b/g, "km");
}

export async function fetchGempa() {
  const maxRetries = 3;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const url = `${BMKG_DATA_URL}?t=${Date.now()}`;
      const res = await axios.get(url, {
        timeout: 15000,
        headers: BMKG_HEADERS,
      });

      const payload = res.data;
      const info = payload?.info;

      if (!info) {
        throw new Error("Data gempa BMKG (info) tidak ditemukan");
      }

      const tanggal = formatTanggal(info.date);
      const jam = sanitizeText(info.time) || "-";
      const validShakemap = sanitizeText(info.shakemap)?.replace(/^\/+/, "") || null;
      const shakemapUrl = buildShakemapUrl(validShakemap);
      const validDirasakan = sanitizeText(info.felt);

      return {
        id: `${tanggal} ${jam}`,
        eventid: sanitizeText(info.eventid),
        tanggal,
        jam,
        sent: sanitizeText(payload.sent),
        magnitude: Number.parseFloat(info.magnitude) || 0,
        wilayah: sanitizeText(info.area) || "-",
        potensi: sanitizeText(info.potential) || "-",
        kedalaman: normalizeDepth(info.depth),
        koordinat: normalizeCoordinates(info),
        lintang: sanitizeText(info.latitude),
        bujur: sanitizeText(info.longitude),
        subject: sanitizeText(info.subject),
        instruction: sanitizeText(info.instruction),
        dirasakan: validDirasakan,
        shakemap: validShakemap,
        shakemapUrl,
      };
    } catch (err) {
      const status = err.response?.status;

      // Retry untuk: timeout/network error (no status), 429, 5xx server error
      const isRetryable =
        !status || // timeout, ECONNRESET, DNS error, dll
        status === 429 || // Rate limit
        status >= 500; // 500, 502, 503, 504 BMKG server issues

      // Jika error tidak bisa di-retry atau sudah habis percobaan → menyerah
      if (!isRetryable || attempt === maxRetries) {
        console.error(
          "Gagal fetch BMKG:",
          status || err.code || "",
          err.message
        );
        return null;
      }

      // Ambil Retry-After dari BMKG jika tersedia (hanya relevan saat 429)
      const retryAfterRaw = err.response?.headers?.["retry-after"];
      const retryAfterSecs = Number(retryAfterRaw);

      let delay;

      if (!Number.isNaN(retryAfterSecs) && retryAfterSecs > 0) {
        delay = retryAfterSecs * 1000;
      } else {
        // Exponential backoff: 2s → 4s → 8s
        delay = 2000 * 2 ** attempt;
      }

      console.warn(
        `Fetch BMKG gagal (${status || err.message}). Retry ${attempt + 1}/${maxRetries} dalam ${delay}ms...`
      );

      await sleep(delay);
    }
  }

  return null;
}
