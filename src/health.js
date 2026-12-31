import fs from "node:fs";
import { dataPath } from "./paths.js";
import { FETCH_INTERVAL } from "./config.js";

process.env.DATA_DIR ||= "runtime/data";

try {
  const status = JSON.parse(fs.readFileSync(dataPath("status.json"), "utf8"));
  const age = Date.now() - Date.parse(status.checked_at);
  if (
    !status.ok ||
    !Number.isFinite(age) ||
    age > FETCH_INTERVAL * 3 ||
    age < -60000
  )
    throw new Error("stale");
  console.log("Monitor healthy");
} catch {
  console.error("Monitor unhealthy: periksa status dan log feed/webhook.");
  process.exitCode = 1;
}
