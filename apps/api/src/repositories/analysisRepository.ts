import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as typeof import("node:sqlite");
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import type { OptimizationReport } from "../types.js";

export interface SavedAnalysis {
  id: string;
  projectPath: string;
  status: "queued" | "running" | "completed" | "failed" | "cancelled";
  createdAt: string;
  report?: OptimizationReport;
  error?: string;
}

// SQLite persists job state and reports across restarts.
export function createAnalysisRepository(path = process.env.DATABASE_PATH ?? resolve("data/repopulse.sqlite")) {
  if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec("PRAGMA journal_mode=WAL; CREATE TABLE IF NOT EXISTS analyses (id TEXT PRIMARY KEY, payload TEXT NOT NULL)");
  const put = (job: SavedAnalysis) => { db.prepare("INSERT OR REPLACE INTO analyses VALUES (?, ?)").run(job.id, JSON.stringify(job)); return job; };
  const list = (): SavedAnalysis[] => db.prepare("SELECT payload FROM analyses ORDER BY rowid DESC").all().map(row => JSON.parse(String(row.payload)));
  // Interrupted work is visible after restart rather than remaining stuck forever.
  for (const job of list()) if (job.status === "running" || job.status === "queued") put({ ...job, status: "failed", error: "Server restarted during analysis; submit again" });
  return {
    create(projectPath: string) { return put({ id: randomUUID(), projectPath, status: "queued", createdAt: new Date().toISOString() }); },
    put, list,
    get(id: string): SavedAnalysis | undefined { const row = db.prepare("SELECT payload FROM analyses WHERE id = ?").get(id); return row ? JSON.parse(String(row.payload)) : undefined; },
    close() { db.close(); }
  };
}
