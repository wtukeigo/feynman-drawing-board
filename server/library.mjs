import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";

const directory = process.env.FEYNMAN_DRAWING_BOARD_DATA || (process.platform === "darwin"
  ? path.join(os.homedir(), "Library", "Application Support", "Feynman Drawing Board", "Diagrams")
  : path.join(os.homedir(), ".feynman-drawing-board", "diagrams"));
export const validId = id => /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/.test(id);
export async function saveDiagram(diagram, draft = false) {
  await fs.mkdir(directory, { recursive: true, mode: 0o700 });
  const id = draft ? "draft" : randomUUID();
  const record = { id, savedAt: new Date().toISOString(), diagram };
  const temp = path.join(directory, randomUUID() + ".tmp");
  try {
    await fs.writeFile(temp, JSON.stringify(record), { flag: "wx", mode: 0o600 });
    await fs.rename(temp, path.join(directory, id + ".json"));
  } finally {
    await fs.rm(temp, { force: true });
  }
  return id;
}
export async function readDiagram(id) {
  return JSON.parse(await fs.readFile(path.join(directory, id + ".json"), "utf8"));
}
export async function listDiagrams() {
  let files;
  try { files = await fs.readdir(directory); }
  catch (error) { if (error.code === "ENOENT") return []; throw error; }
  const entries = [];
  for (const file of files) {
    const id = path.basename(file, ".json");
    if (file !== id + ".json" || !validId(id)) continue;
    // One damaged file must not hide the others.
    try {
      const { savedAt, diagram } = await readDiagram(id);
      entries.push({ id, savedAt, title: diagram.title });
    } catch {}
  }
  return entries;
}
