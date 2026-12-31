import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import {
  BMKG_DATA_URL,
  BMKG_DATA_URLS,
  buildShakemapUrl,
  eventTime,
  fetchGempa,
  normalizeGempa,
} from "../src/fetchGempa.js";
import axios from "axios";
import { downloadShakemap } from "../src/readme.js";
import { sendToDiscord } from "../src/notifier.js";
import { readState, writeState } from "../src/storage.js";

delete process.env.WEBHOOK_URL;
delete process.env.DATA_DIR;
delete process.env.OUTPUT_DIR;
const { checkGempa } = await import("../src/index.js");

const standard = {
  Infogempa: {
    gempa: {
      Tanggal: "31 Des 2026",
      Jam: "09:16:57 WIB",
      DateTime: "2026-12-31T02:16:57+00:00",
      Coordinates: "-9.69,111.77",
      Lintang: "9.69 LS",
      Bujur: "111.77 BT",
      Magnitude: "6.8",
      Kedalaman: "10 km",
      Wilayah: "178 km Tenggara TRENGGALEK-JATIM",
      Potensi: "Tidak berpotensi tsunami",
      Dirasakan: "",
      Shakemap: "20261231091931.mmi.jpg",
    },
  },
};
const cdn = {
  sent: "2026-12-31T02:19:31Z",
  info: {
    date: "31-12-26",
    time: "09:16:57 WIB",
    point: { coordinates: "111.77,-9.69" },
    magnitude: "6.8",
    depth: "10 Km",
    area: "178 km Tenggara TRENGGALEK-JATIM",
    potential: "Tidak berpotensi tsunami",
    shakemap: "20261231091931.mmi.jpg",
  },
};
const gempa = normalizeGempa(standard);
const httpError = (status, headers = {}) =>
  Object.assign(new Error(`HTTP ${status}`), { response: { status, headers } });

function dependencies(initial = { last_id: null, pending: [] }) {
  let state = structuredClone(initial);
  const notifications = [];
  const renders = [];
  const writes = [];
  return {
    options: {
      read: () => structuredClone(state),
      write: (value) => {
        state = structuredClone(value);
        writes.push(structuredClone(value));
      },
      fetch: async () => gempa,
      notify: async (value) => {
        notifications.push(value.id);
        return true;
      },
      render: async (value) => {
        renders.push(value.id);
      },
      webhookEnabled: true,
      threshold: 0,
      now: () => eventTime(gempa) + 60000,
      report: () => {},
      remember: () => {},
    },
    state: () => state,
    notifications,
    renders,
    writes,
  };
}

function inTemporaryDirectory(fn) {
  return async () => {
    const cwd = process.cwd();
    const tempRoot = path.join(os.tmpdir(), "opencode");
    fs.mkdirSync(tempRoot, { recursive: true });
    const temp = fs.mkdtempSync(path.join(tempRoot, "autogempa-test-"));
    process.chdir(temp);
    try {
      await fn(temp);
    } finally {
      process.chdir(cwd);
      fs.rmSync(temp, { recursive: true, force: true });
    }
  };
}

test("normalizes both BMKG schemas without reversing the standard coordinates", () => {
  const other = normalizeGempa(cdn);
  assert.equal(other.id, gempa.id);
  assert.equal(gempa.koordinat, "-9.69,111.77");
  assert.equal(other.koordinat, gempa.koordinat);
  assert.equal(other.kedalaman, "10 km");
  assert.equal(gempa.dirasakan, null);
  assert.equal(eventTime(gempa), Date.parse(standard.Infogempa.gempa.DateTime));
});

test("rejects malformed upstream data instead of recording a zero magnitude event", () => {
  for (const payload of [
    null,
    "<html>blocked</html>",
    { info: {} },
    { Infogempa: { gempa: [] } },
  ]) {
    assert.throws(() => normalizeGempa(payload));
  }
  for (const fields of [
    { Magnitude: "bad" },
    { Magnitude: "" },
    { Coordinates: "200,111" },
    { Jam: "25:61:00 WIB" },
    { Tanggal: "31 Feb 2026" },
  ]) {
    assert.throws(() =>
      normalizeGempa({
        Infogempa: { gempa: { ...standard.Infogempa.gempa, ...fields } },
      }),
    );
  }
});

test("only accepts BMKG shakemap filenames", () => {
  assert.equal(buildShakemapUrl(null), null);
  assert.equal(buildShakemapUrl("../../image.jpg"), null);
  assert.equal(buildShakemapUrl("https://example.com/image.jpg"), null);
  assert.equal(buildShakemapUrl(gempa.shakemap), gempa.shakemapUrl);
});

test("uses the documented public API first without timestamp query strings", async () => {
  const calls = [];
  const result = await fetchGempa({
    get: async (url, options) => {
      calls.push(url);
      assert.ok(options.timeout <= 6000);
      assert.ok(options.signal instanceof AbortSignal);
      return { data: standard };
    },
  });
  assert.equal(result.id, gempa.id);
  assert.deepEqual(calls, [BMKG_DATA_URL]);
});

test("403 immediately falls back; forbidden endpoints are not retried", async () => {
  const calls = [];
  const result = await fetchGempa({
    get: async (url) => {
      calls.push(url);
      if (url === BMKG_DATA_URL) throw httpError(403);
      return { data: standard };
    },
  });
  assert.equal(result.id, gempa.id);
  assert.deepEqual(calls, BMKG_DATA_URLS.slice(0, 2));
  const forbidden = [];
  await assert.rejects(
    fetchGempa({
      get: async (url) => {
        forbidden.push(url);
        throw httpError(403);
      },
    }),
    /Semua sumber/,
  );
  assert.deepEqual(forbidden, BMKG_DATA_URLS);
});

test("falls back on invalid JSON schema and can normalize the CDN response", async () => {
  const result = await fetchGempa({
    get: async (url) => ({ data: url === BMKG_DATA_URLS[2] ? cdn : "<html/>" }),
  });
  assert.equal(result.id, gempa.id);
});

test("honors a total network budget and does not sleep for an excessive retry-after", async () => {
  let clock = 0;
  let count = 0;
  await assert.rejects(
    fetchGempa({
      now: () => clock,
      budgetMs: 1000,
      get: async () => {
        count++;
        clock += 1000;
        throw new Error("network timeout");
      },
      wait: async () => assert.fail("must not wait after deadline"),
    }),
  );
  assert.equal(count, 1);
  await assert.rejects(
    fetchGempa({
      get: async () => {
        throw httpError(429, { "retry-after": "600" });
      },
      wait: async () => assert.fail("must not wait ten minutes"),
    }),
  );
});

test("retries transient upstream failures within the budget", async () => {
  let count = 0;
  const waits = [];
  const result = await fetchGempa({
    get: async () => {
      count++;
      if (count <= BMKG_DATA_URLS.length) throw httpError(503);
      return { data: standard };
    },
    wait: async (ms) => waits.push(ms),
  });
  assert.equal(result.id, gempa.id);
  assert.equal(count, 4);
  assert.deepEqual(waits, [500]);
});

test("fetch failure propagates without replacing a checkpoint", async () => {
  const dep = dependencies({ last_id: gempa.id, pending: [] });
  await assert.rejects(
    checkGempa({
      ...dep.options,
      fetch: async () => {
        throw new Error("403");
      },
    }),
    /403/,
  );
  assert.equal(dep.writes.length, 0);
  assert.equal(dep.notifications.length, 0);
});

test("failed Discord delivery remains pending and is retried for the same earthquake", async () => {
  const dep = dependencies();
  await assert.rejects(
    checkGempa({ ...dep.options, notify: async () => false }),
    /Webhook gagal/,
  );
  assert.equal(dep.state().pending[0].id, gempa.id);
  await checkGempa(dep.options);
  assert.equal(dep.state().pending.length, 0);
  await checkGempa(dep.options);
  assert.deepEqual(dep.notifications, [gempa.id]);
});

test("notification precedes shakemap rendering and its success survives a render failure", async () => {
  const dep = dependencies();
  await assert.rejects(
    checkGempa({
      ...dep.options,
      render: async () => {
        assert.deepEqual(dep.notifications, [gempa.id]);
        throw new Error("render failed");
      },
    }),
    /render failed/,
  );
  assert.equal(dep.state().pending.length, 0);
  await checkGempa(dep.options);
  assert.deepEqual(dep.notifications, [gempa.id]);
});

test("legacy checkpoint does not resend an event on migration", async () => {
  const dep = dependencies({ last_id: gempa.id });
  await checkGempa({
    ...dep.options,
    read: () => ({ last_id: gempa.id, pending: [] }),
  });
  assert.equal(dep.notifications.length, 0);
});

test("stale fallback data cannot rewind the last event or send an old alert", async () => {
  const dep = dependencies({ last_id: gempa.id, pending: [] });
  const old = normalizeGempa({
    Infogempa: {
      gempa: { ...standard.Infogempa.gempa, Tanggal: "30 Des 2026" },
    },
  });
  await checkGempa({ ...dep.options, fetch: async () => old });
  assert.equal(dep.state().last_id, gempa.id);
  assert.equal(dep.renders.length, 0);
  assert.equal(dep.notifications.length, 0);
});

test("magnitude filter and disabled webhook still update earthquake data", async () => {
  for (const overrides of [{ threshold: 7 }, { webhookEnabled: false }]) {
    const dep = dependencies();
    const poll = checkGempa({
      ...dep.options,
      ...overrides,
      readmeOnly: false,
    });
    if (overrides.webhookEnabled === false)
      await assert.rejects(poll, /WEBHOOK_URL/);
    else await poll;
    assert.equal(
      dep.state().pending.length,
      overrides.webhookEnabled === false ? 1 : 0,
    );
    assert.equal(dep.state().last_id, gempa.id);
    assert.equal(dep.notifications.length, 0);
    assert.equal(dep.renders.length, 1);
  }
});

test("existing pending delivery can recover even when BMKG is unavailable", async () => {
  const dep = dependencies({ last_id: gempa.id, pending: [gempa] });
  await assert.rejects(
    checkGempa({
      ...dep.options,
      fetch: async () => {
        throw new Error("upstream down");
      },
    }),
    /upstream down/,
  );
  assert.equal(dep.state().pending.length, 0);
  assert.deepEqual(dep.notifications, [gempa.id]);
});

test(
  "stable state does not render or write files again",
  inTemporaryDirectory(async () => {
    fs.writeFileSync(
      "README.md",
      `${gempa.tanggal} ${gempa.jam}\n![Shakemap](assets/shakemap.jpg)`,
    );
    fs.mkdirSync("assets");
    fs.writeFileSync("assets/shakemap.jpg", "existing image");
    const dep = dependencies({
      last_id: gempa.id,
      pending: [],
      rendered: JSON.stringify(gempa),
      scan_since: eventTime(gempa),
      seen_ids: [gempa.id],
    });
    await checkGempa(dep.options);
    assert.equal(dep.renders.length, 0);
    assert.equal(dep.writes.length, 0);
  }),
);

test(
  "checkpoint roundtrip is atomic and legacy state remains compatible",
  inTemporaryDirectory(async () => {
    assert.deepEqual(readState(), { last_id: null, pending: [] });
    writeState({ last_id: gempa.id, pending: [gempa] });
    assert.equal(readState().pending[0].id, gempa.id);
    assert.equal(fs.existsSync("data/last.json.tmp"), false);
    fs.writeFileSync("data/last.json", JSON.stringify({ last_id: gempa.id }));
    assert.deepEqual(readState(), { last_id: gempa.id, pending: [] });
    fs.writeFileSync("data/last.json", "broken");
    assert.throws(readState);
  }),
);

test(
  "README self-healing without a shakemap does not erase history",
  inTemporaryDirectory(async () => {
    fs.mkdirSync("data", { recursive: true });
    fs.writeFileSync("data/history.json", "[]");
    const { updateReadme: render } = await import("../src/readme.js");
    await render({ ...gempa, shakemap: null, shakemapUrl: null });
    const markdown = fs.readFileSync("README.md", "utf8");
    assert.ok(markdown.includes("60 detik"));
    assert.ok(markdown.includes(BMKG_DATA_URL));
    assert.equal(
      JSON.parse(fs.readFileSync("data/history.json", "utf8")).length,
      1,
    );
    const unchanged = fs.readFileSync("README.md", "utf8");
    await render({ ...gempa, shakemap: null, shakemapUrl: null });
    assert.equal(fs.readFileSync("README.md", "utf8"), unchanged);
    assert.equal(
      JSON.parse(fs.readFileSync("data/history.json", "utf8")).length,
      1,
    );
  }),
);

test(
  "shakemap errors never retain a previous earthquake image",
  inTemporaryDirectory(async () => {
    fs.mkdirSync("assets");
    const original = axios.get;
    try {
      for (const error of [
        httpError(404),
        httpError(403),
        new Error("timeout"),
      ]) {
        fs.writeFileSync("assets/shakemap.jpg", "old image");
        axios.get = async () => {
          throw error;
        };
        await downloadShakemap(gempa);
        assert.equal(fs.existsSync("assets/shakemap.jpg"), false);
      }
      axios.get = async () => ({
        data: Buffer.from("<html>denied</html>"),
        headers: { "content-type": "text/html" },
      });
      await downloadShakemap(gempa);
      assert.equal(fs.existsSync("assets/shakemap.jpg"), false);
      axios.get = async () => ({
        data: Buffer.from([255, 216, 255, 217]),
        headers: { "content-type": "image/jpeg" },
      });
      assert.equal(await downloadShakemap(gempa), "assets/shakemap.jpg");
    } finally {
      axios.get = original;
    }
  }),
);

test("Discord webhook requests wait for a response to make retries safer", async () => {
  const calls = [];
  const result = await sendToDiscord(gempa, {
    url: "https://discord.com/api/webhooks/test/token",
    post: async (url, payload, options) => {
      calls.push({ url, payload, options });
    },
  });
  assert.equal(result, true);
  assert.equal(new URL(calls[0].url).searchParams.get("wait"), "true");
  assert.ok(calls[0].options.signal instanceof AbortSignal);
});

test("Discord rate limits have bounded retries and timeouts are not retried immediately", async () => {
  for (const status of [429, 500, undefined]) {
    let count = 0;
    const waits = [];
    const result = await sendToDiscord(gempa, {
      url: "https://discord.com/api/webhooks/test/token",
      post: async () => {
        count++;
        if (count === 1) throw httpError(status, { "retry-after": "1" });
      },
      wait: async (ms) => waits.push(ms),
    });
    assert.equal(result, status === 429);
    assert.equal(count, status === 429 ? 2 : 1);
    assert.equal(waits.length, status === 429 ? 1 : 0);
  }
  const result = await sendToDiscord(gempa, {
    url: "https://discord.com/api/webhooks/test/token",
    post: async () => {
      throw httpError(429, { "retry-after": "600" });
    },
    wait: async () => assert.fail("must not wait ten minutes"),
  });
  assert.equal(result, false);
});

test(
  "CLI returns failure when all BMKG endpoints reject access",
  inTemporaryDirectory(async () => {
    writeState({ last_id: gempa.id, pending: [] });
    const before = fs.readFileSync("data/last.json", "utf8");
    const indexUrl = new URL("../src/index.js", import.meta.url).href;
    const axiosUrl = new URL("../node_modules/axios/index.js", import.meta.url)
      .href;
    const script = `
    import { fileURLToPath } from 'node:url';
    const { default: axios } = await import(${JSON.stringify(axiosUrl)});
    axios.get = async () => { throw Object.assign(new Error('forbidden'), { response: { status: 403 } }); };
    process.argv[1] = fileURLToPath(${JSON.stringify(indexUrl)});
    await import(${JSON.stringify(indexUrl)});
  `;
    const result = spawnSync(
      process.execPath,
      ["--input-type=module", "-e", script],
      {
        env: { ...process.env, WEBHOOK_URL: "", MIN_MAGNITUDE: "0" },
        encoding: "utf8",
      },
    );
    assert.equal(result.status, 1);
    assert.ok(result.stderr.includes("Semua sumber BMKG gagal"));
    assert.equal(fs.readFileSync("data/last.json", "utf8"), before);
  }),
);

test("invalid magnitude configuration fails instead of silently disabling the filter", () => {
  const result = spawnSync(
    process.execPath,
    ["--input-type=module", "-e", "await import('./src/config.js')"],
    {
      cwd: path.resolve(import.meta.dirname, ".."),
      env: { ...process.env, MIN_MAGNITUDE: "invalid", WEBHOOK_URL: "" },
      encoding: "utf8",
    },
  );
  assert.notEqual(result.status, 0);
  assert.ok(result.stderr.includes("MIN_MAGNITUDE"));
});
