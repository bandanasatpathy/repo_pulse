import { createApp } from "./app.js";
import { env } from "./config/env.js";

if (process.env.NODE_ENV === "production" && (!process.env.API_KEY || !process.env.PROJECTS_ROOT)) throw new Error("Production requires API_KEY and PROJECTS_ROOT");
const app = createApp();
const server = app.listen(env.port, process.env.HOST ?? "127.0.0.1", () => console.log(`API listening on port ${env.port}`));
let stopping = false;
function shutdown() {
  if (stopping) return;
  stopping = true;
  app.locals.close();
  server.close();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
