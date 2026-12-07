import { createServer, type Server } from "node:http";
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { createApp } from "./app.js";
import { createAnalysisRepository } from "./repositories/analysisRepository.js";
import { vi } from "vitest";

let server: Server;
let directory: string;
afterEach(async () => {
  vi.unstubAllEnvs();
  if (server) await new Promise<void>((resolve) => server.close(() => resolve()));
  if (directory) rmSync(directory, { recursive: true, force: true });
});

it("requires bearer authentication and validates pagination", async () => {
  vi.stubEnv("API_KEY", "test-only-key");
  server = createServer(createApp(":memory:"));
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  expect((await fetch(`${base}/api/v1/analyses`)).status).toBe(401);
  const headers = { authorization: "Bearer test-only-key" };
  expect((await fetch(`${base}/api/v1/analyses`, { headers })).status).toBe(200);
  expect((await fetch(`${base}/api/v1/analyses?limit=-1`, { headers })).status).toBe(400);
  expect((await fetch(`${base}/health`)).status).toBe(200);
});

it("validates requests and completes background reports over HTTP", async () => {
  directory = mkdtempSync(join(tmpdir(), "repopulse-api-"));
  writeFileSync(join(directory, "package.json"), JSON.stringify({ scripts: { test: "vitest", build: "tsc" }, dependencies: { example: "http://example.test/package.tgz" } }));
  server = createServer(createApp(":memory:"));
  await new Promise<void>(resolve => server.listen(0, "127.0.0.1", resolve));
  const address = server.address() as { port: number };
  const base = `http://127.0.0.1:${address.port}`;
  const post = (body: unknown) => fetch(`${base}/api/v1/analyses`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  expect((await post({})).status).toBe(400);
  expect((await fetch(`${base}/api/v1/analyses/missing`)).status).toBe(404);
  const response = await post({ projectPath: directory });
  expect(response.status).toBe(202);
  const { data: job } = await response.json();
  let result;
  for (let attempt = 0; attempt < 100; attempt++) {
    result = (await (await fetch(`${base}/api/v1/analyses/${job.id}`)).json()).data;
    if (["completed", "failed"].includes(result.status)) break;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  expect(result.status).toBe("completed");
  expect(result.report.findings[0].category).toBe("security");
  expect((await (await fetch(`${base}/api/v1/analyses`)).json()).total).toBe(1);
  const invalid = await post({ projectPath: join(directory, "missing") });
  const invalidId = (await invalid.json()).data.id;
  for (let attempt = 0; attempt < 100; attempt++) {
    result = (await (await fetch(`${base}/api/v1/analyses/${invalidId}`)).json()).data;
    if (result.status === "failed") break;
    await new Promise(resolve => setTimeout(resolve, 50));
  }
  expect(result.status).toBe("failed");
}, 15000);

it("persists history and marks interrupted jobs failed after restart", () => {
  directory = mkdtempSync(join(tmpdir(), "repopulse-db-"));
  const path = join(directory, "history.sqlite");
  const first = createAnalysisRepository(path);
  const job = first.create(directory);
  first.close();
  const second = createAnalysisRepository(path);
  expect(second.get(job.id)?.status).toBe("failed");
  expect(second.list()).toHaveLength(1);
  second.close();
});
