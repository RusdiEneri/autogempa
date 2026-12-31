import axios from "axios";
import { WEBHOOK_URL } from "./config.js";
import { buildShakemapUrl } from "./fetchGempa.js";

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function pickRandom(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function truncate(text, maxLength) {
  const value = String(text ?? "");
  if (value.length <= maxLength) return value;
  return `${value.slice(0, maxLength - 3)}...`;
}

function fillTemplate(template, vars) {
  return template.replace(/\{(\w+)\}/g, (_, key) => vars[key] ?? "");
}

function isTsunamiPotential(potensi) {
  const text = String(potensi ?? "").toLowerCase();
  const noTsunami = /tidak\s+berpotensi\s+tsunami/.test(text);
  return !noTsunami && /tsunami/.test(text);
}

function parseSentTimestamp(sent) {
  if (!sent) return new Date().toISOString();
  const normalized = String(sent)
    .trim()
    .replace(/WIB$/i, "+07:00")
    .replace(/WITA$/i, "+08:00")
    .replace(/WIT$/i, "+09:00");
  const date = new Date(normalized);
  return Number.isNaN(date.getTime())
    ? new Date().toISOString()
    : date.toISOString();
}

function getDepthBadge(kedalaman) {
  const km = Number.parseFloat(String(kedalaman ?? ""));
  if (!Number.isFinite(km)) return "Info kedalaman";
  if (km <= 60) return "⚡ Dangkal";
  if (km <= 300) return "🔹 Menengah";
  return "🌊 Dalam";
}

function formatPotentialBadge(potensi) {
  const raw = String(potensi ?? "-").trim();
  const lower = raw.toLowerCase();

  if (isTsunamiPotential(raw)) {
    return `🔴 **${truncate(raw, 180)}**`;
  }
  if (/tidak\s+berpotensi\s+tsunami/.test(lower)) {
    return "🟢 **Aman**\nGak berpotensi tsunami";
  }
  if (/dirasakan/.test(lower)) {
    return "🟠 **Dirasakan**\nMasyarakat sekitar";
  }
  return truncate(raw, 180) || "-";
}

function buildMapsUrl(koordinat) {
  const match = String(koordinat ?? "")
    .trim()
    .match(/^(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)$/);
  if (!match) return null;
  return `https://www.google.com/maps?q=${match[1]},${match[2]}`;
}

function getAlertProfile(gempa) {
  if (isTsunamiPotential(gempa.potensi)) {
    return {
      color: 0xff0033,
      label: "DARURAT TSUNAMI",
      bar: "🟥🟥🟥🟥🟥",
      hooks: [
        "🚨 **WARNING SERIUS!** Gempa **M {mag}** di **{wilayah}** — **{potensi}**! Cek lokasi sekarang!",
        "⚠️ **URGENT ALERT!** Gempa **M {mag}** ({wilayah}) — pantau potensi tsunami resmi BMKG sekarang!",
      ],
      titles: [
        "🚨 WARNING TSUNAMI • M {mag} di {wilayah}",
        "🌊 SIAGA DARURAT • M {mag} • {wilayah}",
      ],
      leadIns: [
        "Serius, jangan anggap enteng. Jauhi pantai & langsung bergerak ke tempat lebih tinggi sambil pantau arahan resmi BMKG/BPBD.",
      ],
      defaultReminder:
        "Jauhi pantai, muara sungai, & area pesisir sekarang. Jangan tunggu ombak kelihatan — evakuasi ke tempat tinggi!",
    };
  }

  if (gempa.magnitude >= 6) {
    return {
      color: 0xe63946,
      label: "GUNCANGAN GEDE",
      bar: "🟥🟥🟥🟥⬛",
      hooks: [
        "🚨 **WHOA, GEDE BANGET!** Baru aja gempa **M {mag}** di **{wilayah}**! Stay safe ya!",
        "⚠️ **WARNING KERAS!** Gempa **M {mag}** goyang area **{wilayah}** — kabarin orang rumah!",
        "🚨 **NO CAP, INI GEDE!** Terdeteksi **M {mag}** di **{wilayah}**, langsung cek sekitar!",
      ],
      titles: [
        "🚨 M {mag} — Guncangan Gede! Cek Sekitar Sekarang",
        "⚠️ RED ALERT • M {mag} Goyang {wilayah}",
        "💥 GEMPA GEDE M {mag} • Stay Safe Guys!",
      ],
      leadIns: [
        "Kalau kerasa di tempat kamu, **drop, cover, hold on** dulu! Jauhi kaca, lemari tinggi, dan tiang listrik.",
        "Jangan panik tapi jangan santai juga — lindungi kepala, siap-siap gempa susulan, dan cek kondisi keluarga.",
        "Auto mode siaga! Abis guncangan reda, keluar ke area terbuka & hindari lift dulu ya.",
      ],
      defaultReminder:
        "Waspada gempa susulan! Jauhi bangunan retak, pastiin listrik/gas aman, & pantau terus kanal resmi BMKG.",
    };
  }

  if (gempa.magnitude >= 5) {
    return {
      color: 0xff6b00,
      label: "SIGNIFIKAN",
      bar: "🟧🟧🟧⬛⬛",
      hooks: [
        "⚠️ **Heads up!** Ada gempa **M {mag}** di **{wilayah}** — aman semua nggak?",
        "📢 **Vibe check bumi!** Gempa **M {mag}** baru aja kejadian di **{wilayah}** 👀",
        "🚨 **Warning masuk!** Baru terdeteksi **M {mag}** deket **{wilayah}**, cek info lengkapnya!",
        "⚡ **Stay alert, guys!** BMKG baru rilis gempa **M {mag}** di **{wilayah}**.",
      ],
      titles: [
        "⚠️ M {mag} • Jangan Panik, Cek Sekitar Dulu!",
        "🚨 ALERT M {mag} — {wilayah}",
        "📢 Breaking: Bumi Goyang M {mag}!",
        "⚡ Warning Gempa M {mag} • Stay Safe Bestie",
      ],
      leadIns: [
        "Kerasa goyang nggak barusan? Tetap kalem, jangan buru-buru panik, tapi tetep waspada susulan ya.",
        "Reminder tipis-tipis: kalau lagi di gedung tinggi, jauhi jendela & jangan pakai lift dulu.",
        "Drop scroll-nya bentar, cek sekitar & pastiin barang-barang gantung di kamar aman!",
        "Bumi baru aja ngasih warning menengah-atas. Stay grounded & kabarin temen/keluarga di dekat titik gempa.",
      ],
      defaultReminder:
        "Hati-hati gempa susulan ya. Keep HP terisi & pantau update resmi dari BMKG.",
    };
  }

  if (gempa.magnitude >= 4) {
    return {
      color: 0xf59e0b,
      label: "SEDANG",
      bar: "🟨🟨⬛⬛⬛",
      hooks: [
        "🟡 **Eh bentar, ada gempa M {mag}** di **{wilayah}** — kerasa di tempat kamu?",
        "👀 **Spill info!** Baru aja geter **M {mag}** di **{wilayah}**.",
        "⚡ **Quick update:** Gempa **M {mag}** ke-detect di **{wilayah}**.",
      ],
      titles: [
        "🟡 M {mag} — Getaran Baru Terdeteksi",
        "👀 Kerasa Goyang? M {mag} di {wilayah}",
        "⚡ Update Gempa M {mag} • Tetap Waspada",
      ],
      leadIns: [
        "Walau belum masuk kategori gede, tetep keep an eye out ya. Bisa jadi ada susulan kecil.",
        "Kalau kerasa goyang tipis, tinggal pastiin aja posisi kamu jauh dari benda mudah jatuh.",
        "Santai tapi nggak lengah. Cek sekitar & kabarin grup kalau ikut ngerasain!",
      ],
      defaultReminder:
        "Tetap tenang, cek barang di rak/dinding, & ikutin info resmi BMKG.",
    };
  }

  return {
    color: 0x38bdf8,
    label: "RINGAN",
    bar: "🟦⬛⬛⬛⬛",
    hooks: [
      "👀 **Plot twist dikit:** Baru aja gempa kecil **M {mag}** di **{wilayah}**.",
      "🫠 **Bumi lagi stretch?** Ada gempa ringan **M {mag}** di **{wilayah}**.",
      "📡 **Radar bunyi!** Gempa **M {mag}** terdeteksi di **{wilayah}**.",
    ],
    titles: [
      "👀 M {mag} — Getaran Ringan Terdeteksi",
      "📡 Info Gempa Ringan M {mag}",
      "🫠 Bumi Goyang Tipis • M {mag}",
    ],
    leadIns: [
      'Guncangannya ringan sih, tapi lumayan bikin mikir "tadi truk lewat apa gempa ya?" 🤔',
      "Stay chill tapi tetap aware! Info resmi BMKG udah masuk di bawah ini.",
      "Cuma update biar nggak kudet — kalau deket titik pusat mungkin sempet kerasa dikit.",
    ],
    defaultReminder:
      "Tetap kalem, tapi jangan lupa simpan info jalur evakuasi buat jaga-jaga.",
  };
}

export function buildDiscordPayload(gempa) {
  const imageUrl = gempa.shakemapUrl || buildShakemapUrl(gempa.shakemap);
  const mapsUrl = buildMapsUrl(gempa.koordinat);
  const profile = getAlertProfile(gempa);

  const vars = {
    mag: String(gempa.magnitude),
    wilayah: gempa.wilayah,
    potensi: gempa.potensi,
  };

  const content = truncate(fillTemplate(pickRandom(profile.hooks), vars), 2000);
  const title = truncate(fillTemplate(pickRandom(profile.titles), vars), 256);
  const leadIn = pickRandom(profile.leadIns);
  const tagLine = gempa.subject
    ? `\`${gempa.subject}\` • InaTEWS BMKG Realtime`
    : "InaTEWS BMKG Realtime";

  const coordText =
    gempa.lintang && gempa.bujur
      ? `${gempa.lintang}, ${gempa.bujur}`
      : gempa.koordinat || "-";
  const coordValue = mapsUrl
    ? `${coordText}\n[Buka di Maps ↗](${mapsUrl})`
    : coordText;

  const fields = [
    {
      name: "📊 Magnitudo",
      value: `**M ${gempa.magnitude}**\n${profile.bar} ${profile.label}`,
      inline: true,
    },
    {
      name: "📏 Kedalaman",
      value: `**${gempa.kedalaman}**\n${getDepthBadge(gempa.kedalaman)}`,
      inline: true,
    },
    {
      name: "🌊 Tsunami",
      value: formatPotentialBadge(gempa.potensi),
      inline: true,
    },
    {
      name: "🕒 Waktu Kejadian",
      value: `${gempa.tanggal}\n**${gempa.jam}**`,
      inline: true,
    },
    {
      name: "🧭 Koordinat",
      value: truncate(coordValue, 1024),
      inline: true,
    },
    {
      name: "📍 Lokasi / Wilayah",
      value: truncate(`**${gempa.wilayah}**`, 1024),
      inline: false,
    },
  ];

  if (gempa.dirasakan) {
    fields.push({
      name: "📡 Dirasakan (Skala MMI)",
      value: truncate(gempa.dirasakan, 1024),
      inline: false,
    });
  }

  const reminderText =
    isTsunamiPotential(gempa.potensi) || !gempa.instruction
      ? gempa.instruction && isTsunamiPotential(gempa.potensi)
        ? `${gempa.instruction}\n${profile.defaultReminder}`
        : profile.defaultReminder
      : gempa.instruction;

  fields.push({
    name: "💡 Reminder",
    value: truncate(reminderText, 1024),
    inline: false,
  });

  const footerSuffix = isTsunamiPotential(gempa.potensi)
    ? "Ikuti arahan resmi BMKG/BPBD!"
    : "Stay safe, bestie!";
  const footerText = gempa.eventid
    ? `BMKG InaTEWS • Event ${gempa.eventid} • ${footerSuffix}`
    : `BMKG InaTEWS • ${footerSuffix}`;

  const embed = {
    author: {
      name: "InaTEWS × BMKG • AutoGempa Live",
      url: "https://www.bmkg.go.id/gempabumi",
    },
    title,
    url: mapsUrl || "https://www.bmkg.go.id/gempabumi",
    description: truncate(`${tagLine}\n\n> ${leadIn}`, 4096),
    color: profile.color,
    fields,
    footer: {
      text: truncate(footerText, 2048),
    },
    timestamp: parseSentTimestamp(gempa.sent),
  };

  if (imageUrl) {
    embed.image = { url: imageUrl };
  }

  return {
    username: "AutoGempa Warning",
    content,
    embeds: [embed],
  };
}

export async function sendToDiscord(
  gempa,
  {
    url = WEBHOOK_URL,
    post = axios.post,
    now = Date.now,
    wait = sleep,
    budgetMs = 20000,
  } = {},
) {
  if (!url) return false;
  const payload = buildDiscordPayload(gempa);
  const target = new URL(url);
  target.searchParams.set("wait", "true");

  // Timeout bisa terjadi setelah pesan diterima; retry langsung hanya untuk 429.
  const deadline = now() + Math.min(20000, budgetMs);
  for (let attempt = 0; attempt < 2; attempt++) {
    const remaining = deadline - now();
    if (remaining <= 0) return false;
    try {
      await post(target.toString(), payload, {
        timeout: Math.min(8000, remaining),
        signal: AbortSignal.timeout(remaining),
      });
      console.log("Notifikasi terkirim ke Discord.");
      return true;
    } catch (err) {
      if (err.response?.status === 429 && attempt === 0) {
        const raw = err.response.headers?.["retry-after"];
        const seconds = Number(raw);
        const headerMs =
          Number.isFinite(seconds) && seconds > 0
            ? seconds * 1000
            : Date.parse(raw) - now();
        const bodyMs = Number(err.response.data?.retry_after) * 1000;
        const delayMs = Math.max(500, headerMs || bodyMs || 2000) + 250;
        if (!Number.isFinite(delayMs) || delayMs >= deadline - now()) {
          console.warn(
            "Discord masih rate-limit; antrean dicoba pada pemeriksaan berikutnya.",
          );
          return false;
        }
        await wait(delayMs);
        continue;
      }
      console.error(
        "Gagal kirim webhook:",
        err.response?.status || err.code || "network error",
      );
      return false;
    }
  }
  return false;
}
