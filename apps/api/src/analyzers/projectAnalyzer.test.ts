import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { runAnalysis } from "../services/analysisService.js";

const created: string[] = [];
afterEach(() => { for (const path of created.splice(0)) rmSync(path, { recursive: true, force: true }); });

describe("project analysis", () => {
  it("returns evidence and solutions for missing scripts", () => {
    const path = mkdtempSync(join(tmpdir(), "repopulse-"));
    created.push(path);
    writeFileSync(join(path, "package.json"), JSON.stringify({ dependencies: { react: "*" } }));
    const report = runAnalysis(path);
    expect(report.detected.framework).toBe("React");
    expect(report.summary).toEqual({ total: 4, high: 0, medium: 2, low: 2 });
    expect(report.findings[0]).toMatchObject({ id: "missing-test-script", evidence: "scripts.test is missing or empty" });
    expect(report.findings[0].recommendation).toContain("test script");
  });

  it("rejects malformed or unsupported projects", () => {
    const path = mkdtempSync(join(tmpdir(), "repopulse-"));
    created.push(path);
    expect(() => runAnalysis(path)).toThrow("package.json not found");
    writeFileSync(join(path, "package.json"), "{");
    expect(() => runAnalysis(path)).toThrow("valid JSON object");
  });
});
