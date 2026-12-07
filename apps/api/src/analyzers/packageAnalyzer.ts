import type { Finding } from "../types.js";
import type { Analyzer } from "./types.js";

export const packageAnalyzer: Analyzer = {
  name: "package",
  analyze({ packageJson }): Finding[] {
    const findings: Finding[] = [];
    const scripts = packageJson.scripts && typeof packageJson.scripts === "object" && !Array.isArray(packageJson.scripts) ? packageJson.scripts as Record<string, unknown> : {};
    if (typeof scripts.test !== "string" || !scripts.test.trim()) findings.push({ id: "missing-test-script", title: "No test script detected", severity: "medium", category: "quality", explanation: "The project does not expose a standard test command.", recommendation: "Choose a test runner such as Vitest, add a test script to package.json, and write a first test for an important behavior.", source: "package.json", evidence: "scripts.test is missing or empty" });
    if (typeof scripts.build !== "string" || !scripts.build.trim()) findings.push({ id: "missing-build-script", title: "No build script detected", severity: "low", category: "quality", explanation: "A build command helps validate production output.", recommendation: "If this project is deployed, add a build script appropriate for its framework and run it in CI.", source: "package.json", evidence: "scripts.build is missing or empty" });
    return findings;
  }
};
