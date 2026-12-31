import fs from "node:fs";
import path from "node:path";
import { dataPath } from "./paths.js";

export function readState() {
  const filename = dataPath("last.json");
  if (!fs.existsSync(filename)) return { last_id: null, pending: [] };
  const state = JSON.parse(fs.readFileSync(filename, "utf8"));
  if (
    !state ||
    typeof state !== "object" ||
    Array.isArray(state) ||
    (state.last_id !== undefined &&
      state.last_id !== null &&
      typeof state.last_id !== "string") ||
    (state.pending !== undefined &&
      (!Array.isArray(state.pending) ||
        state.pending.some(
          (event) => !event || typeof event.id !== "string",
        ))) ||
    (state.seen_ids !== undefined &&
      (!Array.isArray(state.seen_ids) ||
        state.seen_ids.some((id) => typeof id !== "string")))
  ) {
    throw new Error(
      "Checkpoint tidak valid; hentikan agar notifikasi lama tidak terkirim ulang.",
    );
  }
  return { ...state, pending: state.pending || [] };
}

export function writeState(state) {
  const filename = dataPath("last.json");
  fs.mkdirSync(path.dirname(filename), { recursive: true });
  const temporary = `${filename}.tmp`;
  fs.writeFileSync(temporary, `${JSON.stringify(state, null, 2)}\n`);
  fs.renameSync(temporary, filename);
}

export function readLast() {
  return readState().last_id;
}

export function writeLast(id) {
  writeState({ ...readState(), last_id: id });
}
