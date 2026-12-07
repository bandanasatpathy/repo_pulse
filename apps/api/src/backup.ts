import { createRequire } from "node:module";
import { resolve } from "node:path";
const { DatabaseSync, backup } = createRequire(import.meta.url)("node:sqlite") as typeof import("node:sqlite");
const source = process.env.DATABASE_PATH ?? "data/repopulse.sqlite";
const destination = process.argv[2];
if (!destination || resolve(source) === resolve(destination)) throw new Error("Provide a different backup destination path");
const db = new DatabaseSync(source, { readOnly: true });
try { await backup(db, destination); console.log("Database backup completed"); }
finally { db.close(); }
