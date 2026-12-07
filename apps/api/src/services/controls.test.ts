import { mkdtempSync, mkdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { validateProjectAccess } from "./projectAccess.js";
import { createAnalysisRepository } from "../repositories/analysisRepository.js";
import { createAnalysisQueue } from "./analysisQueue.js";

it("rejects sibling folders and permits projects inside the configured root", () => {
  const path = mkdtempSync(join(tmpdir(), "repopulse-access-"));
  try {
    mkdirSync(join(path, "allowed")); mkdirSync(join(path, "allowed-other"));
    expect(() => validateProjectAccess(join(path, "allowed-other"), join(path, "allowed"))).toThrow("outside");
    expect(validateProjectAccess(join(path, "allowed"), path)).toContain("allowed");
  } finally { rmSync(path, { recursive: true, force: true }); }
});

it("cancels queued jobs and refuses submissions after shutdown", () => {
  const repository = createAnalysisRepository(":memory:");
  const queue = createAnalysisQueue(repository);
  const job = queue.submit("missing")!;
  expect(queue.cancel(job.id)).toBe(true);
  expect(repository.get(job.id)?.status).toBe("cancelled");
  expect(queue.cancel(job.id)).toBe(false);
  queue.shutdown();
  expect(queue.submit("missing")).toBeUndefined();
  repository.close();
});
