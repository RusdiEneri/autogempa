import fs from "node:fs";
import lockfile from "proper-lockfile";
import { dataPath } from "./paths.js";

export async function withMonitorLock(task) {
  const filename = dataPath("monitor.lock");
  fs.mkdirSync(dataPath("."), { recursive: true });
  if (!fs.existsSync(filename)) fs.writeFileSync(filename, "");
  let release;
  try {
    release = await lockfile.lock(filename, { retries: 0, stale: 120000 });
  } catch {
    throw new Error("Monitor lain sedang berjalan; proses ini dihentikan.");
  }
  try {
    return await task();
  } finally {
    await release();
  }
}
