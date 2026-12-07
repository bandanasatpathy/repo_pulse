import { Router } from "express";
import { analyze } from "../controllers/analysisController.js";
import { z } from "zod";
import { createAnalysisRepository } from "../repositories/analysisRepository.js";
import { createAnalysisQueue } from "../services/analysisQueue.js";
import { validateProjectAccess } from "../services/projectAccess.js";
import { githubUrl } from "../services/githubCheckout.js";

export const analysisRoutes = Router();
analysisRoutes.post("/", analyze);

export function createReportRoutes(databasePath?: string) {
  const router = Router();
  const repository = createAnalysisRepository(databasePath);
  const queue = createAnalysisQueue(repository);
  const inputSchema = z.object({ projectPath: z.string().trim().min(1).max(4096) });

  router.post("/", (req, res, next) => {
    const input = inputSchema.safeParse(req.body);
    if (!input.success) return res.status(400).json({ error: { code: "INVALID_INPUT", message: "Provide a non-empty projectPath" } });
    let path = input.data.projectPath;
    if (/^https?:\/\//i.test(path) && !githubUrl(path)) return res.status(400).json({ error: { code: "INVALID_REPOSITORY", message: "Enter a public GitHub repository URL such as https://github.com/owner/repo" } });
    if (process.env.PROJECTS_ROOT && !githubUrl(path)) {
      try { path = validateProjectAccess(path); }
      catch { return res.status(403).json({ error: { code: "PROJECT_FORBIDDEN", message: "Project must be an existing directory inside PROJECTS_ROOT" } }); }
    }
    try {
      const saved = queue.submit(path);
      if (!saved) return res.status(429).json({ error: { code: "QUEUE_FULL", message: "Try again after a scan completes" } });
      return res.status(202).location(`/api/v1/analyses/${saved.id}`).json({ data: saved });
    } catch (error) { return next(error); }
  });
  router.get("/", (_req, res) => {
    const reports = repository.list().map(({ report, ...job }) => ({ ...job, summary: report?.summary }));
    const parsed = z.object({ limit: z.coerce.number().int().min(1).max(100).default(20), offset: z.coerce.number().int().min(0).default(0) }).safeParse(_req.query);
    if (!parsed.success) return res.status(400).json({ error: { code: "INVALID_PAGINATION", message: "Use limit 1–100 and offset >= 0" } });
    const { limit, offset } = parsed.data;
    res.json({ data: reports.slice(offset, offset + limit), total: reports.length, limit, offset });
  });
  router.post("/:id/cancel", (req, res) => {
    if (!repository.get(String(req.params.id))) return res.status(404).json({ error: { code: "ANALYSIS_NOT_FOUND", message: "Analysis not found" } });
    if (!queue.cancel(String(req.params.id))) return res.status(409).json({ error: { code: "JOB_FINISHED", message: "Only queued or running jobs can be cancelled" } });
    return res.json({ data: repository.get(String(req.params.id)) });
  });
  router.post("/:id/retry", (req, res) => {
    const original = repository.get(String(req.params.id));
    if (!original) return res.status(404).json({ error: { code: "ANALYSIS_NOT_FOUND", message: "Analysis not found" } });
    if (!["failed", "cancelled"].includes(original.status)) return res.status(409).json({ error: { code: "INVALID_STATE", message: "Retry a failed or cancelled job" } });
    let path = original.projectPath;
    if (process.env.PROJECTS_ROOT && !githubUrl(path)) { try { path = validateProjectAccess(path); } catch { return res.status(403).json({ error: { code: "PROJECT_FORBIDDEN", message: "Project is outside the configured root or unavailable" } }); } }
    const job = queue.submit(path);
    if (!job) return res.status(429).json({ error: { code: "QUEUE_FULL", message: "Queue is full" } });
    return res.status(202).location(`/api/v1/analyses/${job.id}`).json({ data: job });
  });
  router.get("/:id", (req, res) => {
    const report = repository.get(String(req.params.id));
    if (!report) return res.status(404).json({ error: { code: "ANALYSIS_NOT_FOUND", message: "Analysis not found" } });
    return res.json({ data: report });
  });
  return { router, shutdown() { queue.shutdown(); repository.close(); } };
}
