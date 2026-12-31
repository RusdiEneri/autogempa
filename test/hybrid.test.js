import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkGempa } from "../src/index.js";
import { fetchEvents, LIST_FEEDS } from "../src/feeds.js";
import { fetchGempa, BMKG_DATA_URLS } from "../src/fetchGempa.js";

const quake = {
  id: "31 Des 2026 09:00:00 WIB",
  tanggal: "31 Des 2026",
  jam: "09:00:00 WIB",
  magnitude: 5.1,
};
const offline = async () => {
  throw Object.assign(new Error("blocked"), { response: { status: 403 } });
};
test("failed list feeds are identified without leaking upstream errors", async () => {
  const result = await fetchEvents({ get: offline, latest: async () => quake });
  assert.deepEqual(result.failedFeeds, ["m5", "dirasakan"]);
});
test("malformed responses are not transient network errors", async () => {
  const calls = [];
  await assert.rejects(
    fetchGempa({
      get: async (url) => {
        calls.push(url);
        return { data: "<html>" };
      },
      wait: async () => {},
    }),
    /Semua sumber/,
  );
  assert.deepEqual(calls, BMKG_DATA_URLS);
});
test("a denied list endpoint is skipped on the next poll when fallback works", async () => {
  const calls = [];
  const get = async (url) => {
    calls.push(url);
    if (url === LIST_FEEDS[0][0]) return offline();
    return {
      data: {
        Infogempa: {
          gempa: [
            {
              Tanggal: quake.tanggal,
              Jam: quake.jam,
              Coordinates: "-9,111",
              Magnitude: "5.1",
              Wilayah: "fixture",
            },
          ],
        },
      },
    };
  };
  const options = { get, latest: async () => quake, now: () => 0 };
  await fetchEvents(options);
  await fetchEvents(options);
  assert.equal(calls.filter((url) => url === LIST_FEEDS[0][0]).length, 1);
  assert.equal(calls.filter((url) => url === LIST_FEEDS[0][1]).length, 2);
  await fetchEvents({ ...options, now: () => 301000 });
  assert.equal(calls.filter((url) => url === LIST_FEEDS[0][0]).length, 2);
});
test("unavailable checkpoint immediately replaces healthy status without raw credentials", async () => {
  let status;
  await assert.rejects(
    checkGempa({
      read: () => {
        throw new Error("sensitive text");
      },
      report: (s) => {
        status = s;
      },
    }),
  );
  assert.equal(status.ok, false);
  assert.equal(status.error, "Checkpoint gagal dibaca");
});
test("atomic status replacement preserves previous file on rename failure", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "hybrid-"));
  const old = process.env.DATA_DIR;
  process.env.DATA_DIR = dir;
  try {
    const file = path.join(dir, "status.json");
    fs.writeFileSync(file, "{}");
    t.mock.method(fs, "renameSync", () => {
      throw new Error("rename failed");
    });
    await assert.rejects(
      checkGempa({ read: () => ({ pending: [] }), fetch: offline }),
      /rename failed/,
    );
    assert.equal(fs.readFileSync(file, "utf8"), "{}");
  } finally {
    if (old === undefined) delete process.env.DATA_DIR;
    else process.env.DATA_DIR = old;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
test("a thrown notification error leaves a recoverable queue and safe status", async () => {
  let state = { last_id: quake.id, pending: [quake] },
    status;
  const options = {
    read: () => structuredClone(state),
    write: (s) => {
      state = structuredClone(s);
    },
    report: (s) => {
      status = s;
    },
    fetch: async () => quake,
    render: async () => {},
    webhookEnabled: true,
  };
  await assert.rejects(
    checkGempa({
      ...options,
      notify: async () => {
        throw new Error("private token");
      },
    }),
  );
  assert.equal(status.pending, 1);
  assert.equal(status.error, "Webhook gagal");
  const restored = await checkGempa({ ...options, notify: async () => true });
  assert.equal(restored.pending, 0);
  assert.equal(restored.error, null);
});
test("monitor reserves minute polling for Actions-only mode and never triggers on push", () => {
  const yaml = fs.readFileSync(
    new URL("../.github/workflows/bmkg.yml", import.meta.url),
    "utf8",
  );
  assert.doesNotMatch(yaml, /^  push:/m);
  assert.match(
    yaml,
    /MAX_CHECKS: .*vars.MONITOR_MODE == 'server' && '1' \|\| github.event_name == 'schedule' && '5'/,
  );
  assert.match(yaml, /WEBHOOK_URL: .*vars.MONITOR_MODE != 'server'/);
  assert.match(yaml, /MONITOR_README_ONLY: .*vars.MONITOR_MODE == 'server'/);
});

test("README-only poll preserves the delivery checkpoint for manual handover", async () => {
  const initial = { last_id: null, pending: [] };
  let sends = 0,
    writes = 0,
    renders = 0;
  await checkGempa({
    read: () => structuredClone(initial),
    write: () => {
      writes++;
    },
    fetch: async () => quake,
    now: () => Date.parse("2026-12-31T02:00:01Z"),
    readmeOnly: true,
    webhookEnabled: true,
    remember: () => {},
    render: async () => {
      renders++;
    },
    notify: async () => {
      sends++;
      return true;
    },
    report: () => {},
  });
  assert.equal(sends, 0);
  assert.equal(writes, 0);
  assert.equal(renders, 1);
});

test("all sources unavailable reports every failed feed", async () => {
  let status;
  await assert.rejects(
    checkGempa({
      read: () => ({ pending: [] }),
      fetch: () => fetchEvents({ get: offline, latest: offline }),
      report: (value) => {
        status = value;
      },
    }),
    /Semua sumber/,
  );
  assert.deepEqual(status.failed_feeds, ["terbaru", "m5", "dirasakan"]);
});

test("latest feed avoids repeated 403s in the same daemon without disabling recovery", async () => {
  const calls = [];
  const get = async (url) => {
    calls.push(url);
    if (url === BMKG_DATA_URLS[0]) return offline();
    return {
      data: {
        Infogempa: {
          gempa: {
            Tanggal: quake.tanggal,
            Jam: quake.jam,
            Coordinates: "-9,111",
            Magnitude: "5.1",
            Wilayah: "fixture",
            Kedalaman: "10 km",
          },
        },
      },
    };
  };
  await fetchGempa({ get, now: () => 0 });
  await fetchGempa({ get, now: () => 60000 });
  assert.deepEqual(calls, [
    BMKG_DATA_URLS[0],
    BMKG_DATA_URLS[1],
    BMKG_DATA_URLS[1],
  ]);
  await fetchGempa({ get, now: () => 300001 });
  assert.deepEqual(calls.slice(-2), BMKG_DATA_URLS.slice(0, 2));
});
