import dotenv from "dotenv";
dotenv.config();

function integer(name, fallback, minimum, maximum) {
  const value = Number(process.env[name] || fallback);
  if (!Number.isInteger(value) || value < minimum || value > maximum) {
    throw new Error(`${name} harus bilangan bulat ${minimum}..${maximum}.`);
  }
  return value;
}

export const WEBHOOK_URL = process.env.WEBHOOK_URL || null;
export const FETCH_INTERVAL = integer("FETCH_INTERVAL", 60000, 30000, 300000);
export const RECOVERY_WINDOW =
  integer("RECOVERY_WINDOW_HOURS", 24, 1, 168) * 3600000;
export const MIN_MAGNITUDE = Number(process.env.MIN_MAGNITUDE || "0");
if (
  !Number.isFinite(MIN_MAGNITUDE) ||
  MIN_MAGNITUDE < 0 ||
  MIN_MAGNITUDE > 10
) {
  throw new Error("MIN_MAGNITUDE harus berupa angka antara 0 dan 10.");
}
if (!WEBHOOK_URL)
  console.warn("WEBHOOK_URL tidak diisi. Notifikasi Discord dinonaktifkan.");
