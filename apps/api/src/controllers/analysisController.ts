import type { Request, Response } from "express";
import { z } from "zod";
import { runAnalysis } from "../services/analysisService.js";

const analyzeSchema = z.object({ projectPath: z.string().trim().min(1) });

export function analyze(req: Request, res: Response) {
  const input = analyzeSchema.safeParse(req.body);
  if (!input.success) return res.status(400).json({ error: "projectPath is required" });
  try { return res.json(runAnalysis(input.data.projectPath)); }
  catch (error) { return res.status(400).json({ error: error instanceof Error ? error.message : "Analysis failed" }); }
}
