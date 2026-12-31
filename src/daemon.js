import { performance } from "node:perf_hooks";
import { setTimeout as delay } from "node:timers/promises";
import { pathToFileURL } from "node:url";
import { FETCH_INTERVAL } from "./config.js";
import { checkGempa } from "./index.js";
import { withMonitorLock } from "./lock.js";

export async function runLoop({
  check = checkGempa,
  interval = FETCH_INTERVAL,
  now = () => performance.now(),
  wait = (ms, signal) => delay(ms, undefined, { signal }),
  signal,
  maxChecks = Infinity,
  onError = (error) => console.error("Pemeriksaan gagal:", error.message),
} = {}) {
  if (!Number.isFinite(interval) || interval <= 0)
    throw new Error("Interval tidak valid");
  let next = now();
  for (let count = 0; count < maxChecks && !signal?.aborted; count++) {
    try {
      await check();
    } catch (error) {
      onError(error);
    }
    if (count + 1 >= maxChecks || signal?.aborted) break;
    next += interval;
    // Lewati slot yang habis, jangan menumpuk permintaan setelah jaringan pulih.
    if (next <= now())
      next += (Math.floor((now() - next) / interval) + 1) * interval;
    try {
      await wait(Math.max(0, next - now()), signal);
    } catch (error) {
      if (!signal?.aborted) throw error;
    }
  }
}

if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  process.env.DATA_DIR ||= "runtime/data";
  process.env.OUTPUT_DIR ||= "runtime/output";
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  try {
    console.log(
      `AutoGempa daemon: target interval ${FETCH_INTERVAL}ms. Satu instance per penyimpanan.`,
    );
    await withMonitorLock(() => runLoop({ signal: controller.signal }));
  } catch (error) {
    console.error("Daemon berhenti:", error.message);
    process.exitCode = 1;
  } finally {
    process.removeListener("SIGINT", stop);
    process.removeListener("SIGTERM", stop);
  }
}
