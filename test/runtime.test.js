import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { test } from "node:test";
import { fetchEvents, normalizeList } from "../src/feeds.js";
import { runLoop } from "../src/daemon.js";
import { checkGempa } from "../src/index.js";
import { eventTime, normalizeGempa } from "../src/fetchGempa.js";
import { withMonitorLock } from "../src/lock.js";
import { writeState, readState } from "../src/storage.js";

const row = {
  Tanggal: "31 Des 2026",
  Jam: "09:00:00 WIB",
  Coordinates: "-9,111",
  Magnitude: "5.2",
  Wilayah: "Test fixture",
  Kedalaman: "10 km",
};
const make = (minute) =>
  normalizeGempa({
    Infogempa: {
      gempa: { ...row, Jam: `09:${String(minute).padStart(2, "0")}:00 WIB` },
    },
  });
const a = make(0),
  b = make(1),
  c = make(2);
function harness(initial) {
  let state = structuredClone(initial);
  const sent = [];
  const history = [];
  return {
    options: {
      read: () => structuredClone(state),
      write: (value) => {
        state = structuredClone(value);
      },
      notify: async (event) => {
        sent.push(event.id);
        return true;
      },
      render: async () => {},
      remember: (event) => history.push(event.id),
      webhookEnabled: true,
      threshold: 0,
      now: () => eventTime(c) + 1000,
      report: () => {},
    },
    state: () => state,
    sent,
    history,
  };
}

test("failed checks report a safe diagnostic status", async () => {
  const h = harness({ last_id: a.id, pending: [] });
  let status;
  await assert.rejects(
    checkGempa({
      ...h.options,
      fetch: async () => {
        throw new Error("BMKG tidak dapat diakses");
      },
      report: (value) => {
        status = value;
      },
    }),
    /BMKG tidak dapat diakses/,
  );
  assert.equal(status.ok, false);
  assert.equal(status.error, "BMKG tidak dapat diakses");
});

test("multiple events between polls are queued oldest first and not sent twice", async () => {
  const h = harness({ last_id: a.id, pending: [] });
  const fetch = async () => ({ events: [c, a, b, c], degraded: false });
  await checkGempa({ ...h.options, fetch });
  assert.deepEqual(h.sent, [b.id, c.id]);
  assert.deepEqual(h.history, [b.id, c.id]);
  assert.equal(h.state().last_id, c.id);
  assert.equal(h.state().pending.length, 0);
  await checkGempa({ ...h.options, fetch });
  assert.deepEqual(h.sent, [b.id, c.id]);
});

test("late list event is recovered without rewinding latest event", async () => {
  const h = harness({
    last_id: c.id,
    last_event_time: eventTime(c),
    scan_since: eventTime(a),
    seen_ids: [a.id, c.id],
    pending: [],
  });
  await checkGempa({
    ...h.options,
    fetch: async () => ({ events: [a, b, c] }),
  });
  assert.deepEqual(h.sent, [b.id]);
  assert.equal(h.state().last_id, c.id);
});

test("first startup sends only latest; old list entries are not spammed", async () => {
  const h = harness({ last_id: null, pending: [] });
  await checkGempa({
    ...h.options,
    fetch: async () => ({ events: [a, b, c] }),
  });
  assert.deepEqual(h.sent, [c.id]);
});

test("expired recovery events are not notified", async () => {
  const h = harness({ last_id: a.id, pending: [] });
  await checkGempa({
    ...h.options,
    now: () => eventTime(c) + 48 * 3600000,
    fetch: async () => ({ events: [a, b, c] }),
  });
  assert.deepEqual(h.sent, []);
  assert.equal(h.state().last_id, c.id);
});

test("partial feed failure still persists available events and reports degraded", async () => {
  const h = harness({ last_id: a.id, pending: [] });
  await assert.rejects(
    checkGempa({
      ...h.options,
      fetch: async () => ({ events: [b], degraded: true }),
    }),
    /Sebagian feed/,
  );
  assert.deepEqual(h.sent, [b.id]);
  assert.equal(h.state().last_id, b.id);
});

test("write failure before delivery cannot send unpersisted alerts", async () => {
  const h = harness({ last_id: a.id, pending: [] });
  await assert.rejects(
    checkGempa({
      ...h.options,
      write: () => {
        throw new Error("disk full");
      },
      fetch: async () => ({ events: [b, c] }),
    }),
    /disk full/,
  );
  assert.deepEqual(h.sent, []);
});

test("failed first notification preserves the full batch for restart", async () => {
  const h = harness({ last_id: a.id, pending: [] });
  await assert.rejects(
    checkGempa({
      ...h.options,
      notify: async () => false,
      fetch: async () => ({ events: [b, c] }),
    }),
    /Webhook gagal/,
  );
  assert.deepEqual(
    h.state().pending.map((e) => e.id),
    [b.id, c.id],
  );
  await checkGempa({
    ...h.options,
    fetch: async () => {
      throw new Error("network down");
    },
  }).catch(() => {});
  assert.deepEqual(h.sent, [b.id, c.id]);
  assert.equal(h.state().pending.length, 0);
});

test("list feeds merge and deduplicate, with latest detail taking precedence", async () => {
  const list = {
    Infogempa: { gempa: [{ ...row }, { ...row, Jam: "09:01:00 WIB" }] },
  };
  const result = await fetchEvents({
    get: async () => ({ data: list }),
    latest: async () => ({ ...b, potensi: "latest detail" }),
  });
  assert.equal(result.events.length, 2);
  assert.equal(result.events[1].potensi, "latest detail");
  assert.equal(result.degraded, false);
  assert.throws(() => normalizeList({ Infogempa: { gempa: [] } }));
});

test("all feeds failed rejects and partial availability is explicit", async () => {
  const get = async () => {
    throw new Error("network error");
  };
  await assert.rejects(
    fetchEvents({ get, latest: get }),
    /Semua sumber BMKG gagal/,
  );
  const result = await fetchEvents({ get, latest: async () => b });
  assert.equal(result.degraded, true);
  assert.equal(result.events[0].id, b.id);
});

test("daemon runs a fixed cadence without overlapping checks, and survives failures", async () => {
  let clock = 0;
  const starts = [],
    errors = [];
  await runLoop({
    interval: 60000,
    maxChecks: 3,
    now: () => clock,
    check: async () => {
      starts.push(clock);
      clock += 1500;
      if (starts.length === 2) throw new Error("temporary");
    },
    wait: async (ms) => {
      clock += ms;
    },
    onError: (error) => errors.push(error.message),
  });
  assert.deepEqual(starts, [0, 60000, 120000]);
  assert.deepEqual(errors, ["temporary"]);
});

test("daemon skips missed slots instead of bursting requests, and honors stop signal", async () => {
  let clock = 0;
  const starts = [];
  const controller = new AbortController();
  await runLoop({
    interval: 60000,
    maxChecks: 4,
    now: () => clock,
    signal: controller.signal,
    check: async () => {
      starts.push(clock);
      clock += 125000;
    },
    wait: async (ms) => {
      clock += ms;
      controller.abort();
    },
  });
  assert.deepEqual(starts, [0]);
  assert.equal(clock, 180000);
});

test("lock excludes another writer and custom data directory survives reopen", async () => {
  const root = path.join(os.tmpdir(), "opencode");
  fs.mkdirSync(root, { recursive: true });
  const directory = fs.mkdtempSync(path.join(root, "autogempa-runtime-"));
  const previous = process.env.DATA_DIR;
  process.env.DATA_DIR = directory;
  try {
    await withMonitorLock(async () => {
      await assert.rejects(
        withMonitorLock(async () => {}),
        /Monitor lain/,
      );
      writeState({ last_id: a.id, pending: [b] });
    });
    await withMonitorLock(async () =>
      assert.equal(readState().pending[0].id, b.id),
    );
  } finally {
    if (previous === undefined) delete process.env.DATA_DIR;
    else process.env.DATA_DIR = previous;
    fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("missing webhook retains eligible alerts across polls and drains once on recovery", async () => {
  const h = harness({ last_id: a.id, pending: [] });
  const options = {
    ...h.options,
    readmeOnly: false,
    threshold: 5,
    fetch: async () => ({ events: [c, { ...a, magnitude: 4 }, b, b] }),
  };
  let status;
  for (let poll = 0; poll < 2; poll++) {
    await assert.rejects(
      checkGempa({
        ...options,
        webhookEnabled: false,
        report: (value) => {
          status = value;
        },
      }),
      /WEBHOOK_URL/,
    );
    assert.equal(status.ok, false);
    assert.equal(status.pending, 2);
    assert.deepEqual(
      h.state().pending.map((item) => item.id),
      [b.id, c.id],
    );
    assert.deepEqual(h.sent, []);
  }
  const restored = await checkGempa({ ...options, fetch: async () => c });
  assert.equal(restored.ok, true);
  assert.deepEqual(h.state().pending, []);
  await checkGempa(options);
  assert.deepEqual(h.sent, [b.id, c.id]);
});

test("missing webhook is unhealthy before the first qualifying earthquake", async () => {
  const h = harness({ last_id: a.id, pending: [] });
  let status;
  await assert.rejects(
    checkGempa({
      ...h.options,
      webhookEnabled: false,
      readmeOnly: false,
      fetch: async () => a,
      report: (value) => {
        status = value;
      },
    }),
    /WEBHOOK_URL/,
  );
  assert.equal(status.ok, false);
  assert.equal(status.pending, 0);
});

test("delivery budget exhaustion fails while preserving the unsent queue", async () => {
  const h = harness({ last_id: a.id, pending: [b, c] });
  let clock = eventTime(c) + 1000;
  const start = clock;
  await assert.rejects(
    checkGempa({
      ...h.options,
      now: () => clock,
      deliveryBudgetMs: 10,
      notify: async () => {
        clock = start + 11;
        return true;
      },
      fetch: async () => c,
    }),
    /Antrean belum habis/,
  );
  assert.deepEqual(h.state().pending.map((event) => event.id), [c.id]);
});

test("README-only polling never moves the published event backwards", async () => {
  const root = path.join(os.tmpdir(), "opencode");
  fs.mkdirSync(root, { recursive: true });
  const dir = fs.mkdtempSync(path.join(root, "autogempa-publish-"));
  const oldData = process.env.DATA_DIR;
  const oldOutput = process.env.OUTPUT_DIR;
  process.env.DATA_DIR = dir;
  process.env.OUTPUT_DIR = dir;
  try {
    writeState({ last_id: a.id, pending: [] });
    const before = fs.readFileSync(path.join(dir, "last.json"), "utf8");
    const options = {
      readmeOnly: true,
      now: () => eventTime(c) + 1000,
      report: () => {},
    };
    await checkGempa({ ...options, fetch: async () => c });
    await checkGempa({ ...options, fetch: async () => b });
    const markdown = fs.readFileSync(path.join(dir, "README.md"), "utf8");
    assert.match(markdown, /\| 🕒 \*\*Waktu\*\* \| 31 Des 2026, 09:02:00 WIB/);
    assert.equal(fs.readFileSync(path.join(dir, "last.json"), "utf8"), before);
  } finally {
    if (oldData === undefined) delete process.env.DATA_DIR;
    else process.env.DATA_DIR = oldData;
    if (oldOutput === undefined) delete process.env.OUTPUT_DIR;
    else process.env.OUTPUT_DIR = oldOutput;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("late recovery updates the README history without replacing the latest event", async () => {
  const root = path.join(os.tmpdir(), "opencode");
  fs.mkdirSync(root, { recursive: true });
  const dir = fs.mkdtempSync(path.join(root, "autogempa-history-"));
  const oldData = process.env.DATA_DIR;
  const oldOutput = process.env.OUTPUT_DIR;
  process.env.DATA_DIR = dir;
  process.env.OUTPUT_DIR = dir;
  try {
    const options = {
      webhookEnabled: true,
      notify: async () => true,
      now: () => eventTime(c) + 1000,
      report: () => {},
    };
    writeState({
      last_id: a.id,
      last_event_time: eventTime(a),
      scan_since: eventTime(a),
      seen_ids: [a.id],
      pending: [],
    });
    await checkGempa({ ...options, fetch: async () => c });
    await checkGempa({ ...options, fetch: async () => ({ events: [b, c] }) });
    const markdown = fs.readFileSync(path.join(dir, "README.md"), "utf8");
    assert.match(markdown, /\*\*Waktu\*\* \| 31 Des 2026, 09:02:00 WIB/);
    assert.match(markdown, /\| 31 Des 2026 09:01:00 WIB \|/);
  } finally {
    if (oldData === undefined) delete process.env.DATA_DIR;
    else process.env.DATA_DIR = oldData;
    if (oldOutput === undefined) delete process.env.OUTPUT_DIR;
    else process.env.OUTPUT_DIR = oldOutput;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("README-only ignores the delivery queue even with an active webhook", async () => {
  const h = harness({ last_id: a.id, pending: [a] });
  const status = await checkGempa({
    ...h.options,
    readmeOnly: true,
    fetch: async () => b,
  });
  assert.equal(status.ok, true);
  assert.equal(status.pending, 1);
  assert.deepEqual(h.state(), { last_id: a.id, pending: [a] });
  assert.deepEqual(h.sent, []);
});
