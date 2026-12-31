import path from "node:path";

export function dataPath(filename) {
  return path.resolve(process.env.DATA_DIR || "data", filename);
}

export function outputPath(filename) {
  return path.resolve(process.env.OUTPUT_DIR || ".", filename);
}
