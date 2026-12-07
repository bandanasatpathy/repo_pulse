import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import { analysisRoutes, createReportRoutes } from "./routes/analysisRoutes.js";
import { healthRoutes } from "./routes/healthRoutes.js";
import { timingSafeEqual } from "node:crypto";

export function createApp(databasePath?: string) {
  const app = express();
  app.use(cors({ origin: process.env.WEB_ORIGIN ?? "http://localhost:5173" }));
  app.use((req, res, next) => {
    const started = Date.now();
    res.on("finish", () => console.log(JSON.stringify({ event: "request", method: req.method, status: res.statusCode, durationMs: Date.now() - started })));
    next();
  });
  app.use(express.json({ limit: "1mb" }));
  app.use("/health", healthRoutes);
  app.use("/api", (req, res, next) => {
    const key = process.env.API_KEY;
    if (key) {
      const supplied = Buffer.from(req.get("authorization") ?? "");
      const expected = Buffer.from(`Bearer ${key}`);
      if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) return res.status(401).json({ error: { code: "UNAUTHORIZED", message: "Valid bearer token required" } });
    }
    next();
  });
  const routes = createReportRoutes(databasePath);
  app.locals.close = routes.shutdown;
  app.use("/api/v1/analyses", routes.router);
  app.use((_req, res) => res.status(404).json({ error: { code: "NOT_FOUND", message: "Endpoint not found" } }));
  const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
    const status = error?.type === "entity.parse.failed" ? 400 : error?.type === "entity.too.large" ? 413 : 500;
    if (status === 500) console.error(JSON.stringify({ event: "request_error", message: "Internal operation failed" }));
    res.status(status).json({ error: { code: status === 500 ? "INTERNAL_ERROR" : "INVALID_REQUEST", message: status === 500 ? "An unexpected error occurred" : "Invalid request body" } });
  };
  app.use(errorHandler);
  return app;
}
