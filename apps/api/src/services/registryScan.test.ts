import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { registryScan } from "./registryScan.js";
import { runAnalysis } from "./analysisService.js";

it("matches resolved versions to advisories and compares latest releases", async () => {
  const path = mkdtempSync(join(tmpdir(), "repopulse-registry-"));
  try {
    writeFileSync(join(path, "package.json"), JSON.stringify({ dependencies: { example: "^1.0.0" } }));
    writeFileSync(join(path, "package-lock.json"), JSON.stringify({ packages: { "node_modules/example": { version: "1.0.0" } } }));
    const request = async (url: unknown) => new Response(JSON.stringify(String(url).endsWith("bulk") ? { example: [{ id: 42, title: "Example advisory", severity: "high", vulnerable_versions: "<2.0.0", url: "https://example.test/advisory" }] } : { version: "2.0.0" }));
    const report = await registryScan(runAnalysis(path), request as typeof fetch);
    expect(report.findings.some(f => f.id === "advisory-42-example")).toBe(true);
    expect(report.findings.some(f => f.id === "outdated-example")).toBe(true);
    const failed = await registryScan(runAnalysis(path), (async () => { throw new Error(); }) as typeof fetch);
    expect(failed.warnings).toContain("Vulnerability lookup failed or timed out; security coverage is incomplete.");
  } finally { rmSync(path, { recursive: true, force: true }); }
});
