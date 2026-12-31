import fs from "fs";
import path from "path";
import { dataPath, outputPath } from "./paths.js";
import axios from "axios";
import { BMKG_HEADERS, buildShakemapUrl, eventTime } from "./fetchGempa.js";

const README_PATH = () => outputPath("README.md");
const ASSETS_DIR = () => outputPath("assets");
const SHAKEMAP_PATH = () => outputPath("assets/shakemap.jpg");
const HISTORY_PATH = () => dataPath("history.json");
const MAX_HISTORY = 15;

/* ================= RIWAYAT GEMPA ================= */

export function readHistory() {
  try {
    if (!fs.existsSync(HISTORY_PATH())) return [];
    const raw = fs.readFileSync(HISTORY_PATH(), "utf8").trim();
    if (!raw) return [];
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data : [];
  } catch (err) {
    console.error("Gagal baca history:", err.message);
    return [];
  }
}

function writeHistory(history) {
  fs.mkdirSync(path.dirname(HISTORY_PATH()), { recursive: true });
  fs.writeFileSync(HISTORY_PATH(), JSON.stringify(history, null, 2));
}

export function pushHistory(gempa) {
  const history = readHistory();
  const existing = history.find((h) => h.id === gempa.id);
  const detectedAt = existing?.detectedAt || new Date().toISOString();
  const filtered = history.filter((h) => h.id !== gempa.id);
  filtered.unshift({ ...gempa, detectedAt });
  const trimmed = filtered
    .sort((a, b) => eventTime(b) - eventTime(a))
    .slice(0, MAX_HISTORY);
  if (JSON.stringify(trimmed) !== JSON.stringify(history))
    writeHistory(trimmed);
  return trimmed;
}

/* ================= DOWNLOAD SHAKEMAP ================= */

export async function downloadShakemap(gempa) {
  // ✅ Tidak ada shakemap valid → bersihkan shakemap lama jika ada
  if (!gempa.shakemap) {
    if (fs.existsSync(SHAKEMAP_PATH())) {
      try {
        fs.unlinkSync(SHAKEMAP_PATH());
      } catch {}
    }
    return null;
  }

  const remoteUrl = gempa.shakemapUrl || buildShakemapUrl(gempa.shakemap);
  if (!remoteUrl) return null;

  try {
    const res = await axios.get(remoteUrl, {
      responseType: "arraybuffer",
      timeout: 5000,
      signal: AbortSignal.timeout(5000),
      maxContentLength: 5 * 1024 * 1024,
      headers: {
        ...BMKG_HEADERS,
        Accept: "image/jpeg,image/*,*/*",
      },
    });

    const contentType = String(
      res.headers?.["content-type"] || "",
    ).toLowerCase();
    const buffer = Buffer.from(res.data);

    if (!contentType.startsWith("image/") || buffer.length === 0) {
      throw new Error(
        `Respons shakemap bukan gambar (content-type: ${contentType || "kosong"}, size: ${buffer.length})`,
      );
    }

    fs.mkdirSync(ASSETS_DIR(), { recursive: true });
    fs.writeFileSync(SHAKEMAP_PATH(), buffer);
    console.log("🗺️ Shakemap disimpan ke assets/shakemap.jpg");
    return "assets/shakemap.jpg";
  } catch (err) {
    console.error("Gagal download shakemap:", err.message);

    // ✅ Jika 404, shakemap belum ada di server BMKG → bersihkan shakemap lama
    if (err.response?.status === 404) {
      console.warn("Shakemap 404 dari BMKG, dianggap tidak tersedia.");
      if (fs.existsSync(SHAKEMAP_PATH())) {
        try {
          fs.unlinkSync(SHAKEMAP_PATH());
        } catch {}
      }
      return null;
    }

    // File lokal lama tidak boleh digunakan untuk kejadian gempa yang berbeda.
    if (fs.existsSync(SHAKEMAP_PATH())) fs.unlinkSync(SHAKEMAP_PATH());
    return remoteUrl;
  }
}

/* ================= GENERATOR README ================= */

function escapeMd(text) {
  return String(text ?? "").replace(/\|/g, "\\|");
}

export function buildReadme(gempa, history, imagePath) {
  const nowWIB = new Intl.DateTimeFormat("id-ID", {
    timeZone: "Asia/Jakarta",
    dateStyle: "full",
    timeStyle: "medium",
  }).format(new Date());

  const imageMd = imagePath
    ? `![Peta Guncangan (Shakemap) BMKG](${imagePath})`
    : "_Shakemap belum tersedia untuk gempa ini._";

  // ✅ Tampilkan baris "Dirasakan" hanya jika ada datanya
  const dirasakanRow = gempa.dirasakan
    ? `| 📡 **Dirasakan** | ${escapeMd(gempa.dirasakan)} |\n`
    : "";

  const historyRows = history
    .map(
      (g) =>
        `| ${escapeMd(g.tanggal)} ${escapeMd(g.jam)} | **M ${g.magnitude}** | ${escapeMd(g.wilayah)} | ${escapeMd(g.kedalaman)} | ${escapeMd(g.potensi)} |`,
    )
    .join("\n");

  return `# 🌍 AutoGempa - Informasi Gempa Terkini Indonesia

> Monitor gempa bumi Indonesia dari **BMKG**. Daemon mendukung target polling **60 detik** pada server yang selalu aktif. GitHub Actions memperbarui README sebagai jalur cadangan, bukan jaminan realtime. Lihat [panduan deployment](DEPLOYMENT.md).

**Update otomatis terakhir:** ${nowWIB}

---

## Gempa Terkini

| Parameter | Detail |
| --- | --- |
| 📊 **Magnitudo** | M ${gempa.magnitude} |
| 📍 **Wilayah** | ${escapeMd(gempa.wilayah)} |
| 🕒 **Waktu** | ${escapeMd(gempa.tanggal)}, ${escapeMd(gempa.jam)} |
| 🧭 **Koordinat** | ${escapeMd(gempa.koordinat)} |
| 📏 **Kedalaman** | ${escapeMd(gempa.kedalaman)} |
| 🌊 **Potensi** | ${escapeMd(gempa.potensi)} |
${dirasakanRow}| 🔗 **Sumber** | [BMKG - InfoGempa Realtime](https://www.bmkg.go.id/gempabumi) |

### Peta Guncangan (Shakemap) BMKG

${imageMd}

---

## 📜 Riwayat ${history.length} Gempa Terakhir

| Waktu | Magnitudo | Wilayah | Kedalaman | Potensi |
| --- | --- | --- | --- | --- |
${historyRows}

---

## 🛠️ Cara Kerja Repository Ini

- Jalankan \`npm start\`, Docker Compose, atau PM2 pada server yang selalu aktif untuk target polling 60 detik. Lihat [DEPLOYMENT.md](DEPLOYMENT.md).
- Monitor membaca gempa terbaru serta daftar 15 gempa M5+ dan 15 gempa dirasakan untuk recovery event beruntun. Recovery tetap terbatas pada cakupan feed dan jendela waktu yang dikonfigurasi.
- Workflow \`.github/workflows/bmkg.yml\` dijadwalkan tiap **5 menit**. Set repository variable \`MONITOR_MODE=server\` setelah perpindahan terkontrol ke daemon agar Actions hanya memperbarui README tanpa mengirim Discord.
- Sumber utama: \`https://www.bmkg.go.id/publik/gempa\`, sesuai [dokumentasi BMKG](https://www.bmkg.go.id/data/gempabumi). Jika gagal, monitor mencoba endpoint resmi lama dan CDN dengan batas waktu total.
- HTTP 403 tidak diulang terus-menerus. Jika semua sumber gagal, pemeriksaan keluar dengan status gagal tanpa mengganti checkpoint gempa.
- Jadwal GitHub Actions bukan layanan real-time: job dapat tertunda atau dilewati. Untuk interval 60 detik sepanjang waktu, gunakan proses di server yang selalu aktif; loop di Actions hanya berlaku selama job berjalan.
- Jika terdeteksi gempa **baru**:
  - \`README.md\` di-generate ulang (info detail + shakemap),
  - gambar shakemap disimpan ke \`assets/shakemap.jpg\`,
  - riwayat disimpan di \`data/history.json\` (maksimal ${MAX_HISTORY} gempa),
  - checkpoint ID disimpan di \`data/last.json\`,
  - semua di-commit & push otomatis ke branch \`main\`.
- **Fitur Self-Healing**: jika BMKG merilis parameter gempa lebih dulu dan gambar shakemap menyusul beberapa menit kemudian, sistem otomatis mengunduh shakemap susulan dan memperbarui \`README.md\` tanpa menduplikasi notifikasi.
- Notifikasi **Discord** tetap dikirim jika magnitudo ≥ \`MIN_MAGNITUDE\`.
- Antrean notifikasi berada di \`data/last.json\`. Item baru dihapus setelah Discord merespons sukses, sehingga kegagalan kirim dapat dicoba lagi pada pemeriksaan berikutnya.
- GitHub Actions membutuhkan secrets \`WEBHOOK_URL\` (wajib saat mengirim Discord), \`MIN_MAGNITUDE\` (default \`0\`), dan \`COMMIT_SIGNING_KEY\` (wajib untuk signed commit). Pastikan token workflow boleh menulis ke \`main\`.
- Jika publikasi checkpoint tidak terkonfirmasi, workflow menahan pengiriman berikutnya. Periksa artifact checkpoint (tersedia 3 hari), commit remote, dan pesan Discord sebelum mengisi \`reconciled_run\`. Lihat [prosedur pemulihan](DEPLOYMENT.md#pemulihan-checkpoint-actions). Pengiriman Discord dan push Git tidak bisa dijadikan satu transaksi.
- Discord tidak menyediakan jaminan exactly-once pada alur ini. Timeout setelah pesan diterima atau runner berhenti sebelum checkpoint tersimpan masih dapat menyebabkan duplikasi.
- Jalankan \`npm ci\` lalu \`npm test\` untuk pengujian tanpa mengirim webhook produksi.

---

<div align="center">

Dibuat dengan ❤️ oleh [RusdiEneri](https://github.com/RusdiEneri) • Sumber data: [BMKG](https://www.bmkg.go.id/)

_README ini dibuat otomatis oleh GitHub Actions - jangan edit manual._

</div>
`;
}

/* ================= ORCHESTRATOR ================= */

export async function updateReadme(gempa) {
  const history = pushHistory(gempa);
  if (eventTime(history[0]) > eventTime(gempa)) gempa = history[0];
  const imagePath = await downloadShakemap(gempa);
  const previous = fs.existsSync(README_PATH())
    ? fs.readFileSync(README_PATH(), "utf8")
    : "";
  const withoutUpdate = (markdown) =>
    markdown.replace(/^\*\*Update otomatis terakhir:\*\* .*$/m, "");
  // Percobaan shakemap yang belum tersedia tidak boleh membuat commit setiap menit.
  if (
    withoutUpdate(buildReadme(gempa, history, imagePath)) ===
    withoutUpdate(previous)
  )
    return;
  const markdown = buildReadme(gempa, history, imagePath);
  fs.mkdirSync(path.dirname(README_PATH()), { recursive: true });
  fs.writeFileSync(README_PATH(), markdown, "utf8");
  console.log("README.md diperbarui.");
}
