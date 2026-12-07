import { fork } from "node:child_process";
import type { createAnalysisRepository } from "../repositories/analysisRepository.js";
import type { OptimizationReport } from "../types.js";

export function createAnalysisQueue(repository: ReturnType<typeof createAnalysisRepository>) {
  const pending: string[] = [];
  let active = false;
  let stopped = false;
  let current: { id: string; cancel: () => void } | undefined;
  function next() {
    if (stopped) return;
    const id = pending.shift();
    if (!id) { active = false; return; }
    active = true;
    const job = repository.get(id)!;
    if (job.status !== "queued") { next(); return; }
    repository.put({ ...job, status: "running" });
    const extension = import.meta.url.endsWith(".ts") ? "ts" : "js";
    const child = fork(new URL(`./analysisWorker.${extension}`, import.meta.url), [], { execArgv: extension === "ts" ? ["--import", "tsx"] : [], stdio: ["ignore", "ignore", "ignore", "ipc"] });
    let finished = false;
    const finish = (result: { report?: OptimizationReport; error?: string }, cancelled = false) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      repository.put({ ...job, status: cancelled ? "cancelled" : result.report ? "completed" : "failed", ...result });
      current = undefined;
      child.kill();
      next();
    };
    const deadline = job.projectPath.startsWith("https://") ? 60 : 30;
    const timer = setTimeout(() => finish({ error: `Analysis exceeded ${deadline} second limit` }), deadline * 1000);
    current = { id, cancel: () => finish({ error: "Analysis cancelled" }, true) };
    child.once("message", (message) => finish(message as { report?: OptimizationReport; error?: string }));
    child.once("error", () => finish({ error: "Analysis worker could not start" }));
    child.once("exit", () => finish({ error: "Analysis worker exited unexpectedly" }));
    child.send(job.projectPath);
  }
  return {
    cancel(id: string) {
      if (current?.id === id) { current.cancel(); return true; }
      const index = pending.indexOf(id);
      if (index < 0) return false;
      pending.splice(index, 1);
      repository.put({ ...repository.get(id)!, status: "cancelled" });
      return true;
    },
    shutdown() {
      stopped = true;
      current?.cancel();
      for (const id of pending.splice(0)) repository.put({ ...repository.get(id)!, status: "cancelled", error: "Server shutting down" });
    },
    submit(path: string) {
      if (stopped || pending.length >= 20) return undefined;
      const job = repository.create(path);
      pending.push(job.id);
      if (!active) setImmediate(() => { if (!active) next(); });
      return job;
    }
  };
}
