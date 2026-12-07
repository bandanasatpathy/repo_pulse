import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { Finding, OptimizationReport } from "../types.js";
import { packageAnalyzer } from "./packageAnalyzer.js";
import type { Analyzer } from "./types.js";
import { dependencyAnalyzer } from "./dependencyAnalyzer.js";
import { sourceAnalyzer } from "./sourceAnalyzer.js";

const analyzers: Analyzer[] = [packageAnalyzer, dependencyAnalyzer, sourceAnalyzer];
const priority = { high: 0, medium: 1, low: 2 };

export function analyzeProject(projectPath: string): OptimizationReport {
  const packageJsonPath = join(projectPath, "package.json");
  if (!existsSync(packageJsonPath)) {
    const candidates = readdirSync(projectPath, { withFileTypes: true })
      .filter(entry => entry.isDirectory() && entry.name !== "node_modules" && !entry.name.startsWith("."))
      .map(entry => entry.name)
      .filter(name => existsSync(join(projectPath, name, "package.json")))
      .sort()
      .slice(0, 5);
    if (candidates.length) {
      throw new Error(`package.json not found in this folder. Run separate scans for: ${candidates.map(name => join(projectPath, name)).join("; ")}.`);
    }
  }
  const packageJson = readPackageJson(packageJsonPath);
  const findings: Finding[] = analyzers.flatMap((analyzer) => analyzer.analyze({ projectPath, packageJson })).sort((a, b) => priority[a.severity] - priority[b.severity]);
  const dependencies = { ...asRecord(packageJson.dependencies), ...asRecord(packageJson.devDependencies) };
  return { projectPath, detected: { language: "JavaScript/TypeScript", packageManager: detectPackageManager(projectPath), framework: detectFramework(dependencies) }, findings, summary: { total: findings.length, high: findings.filter(f => f.severity === "high").length, medium: findings.filter(f => f.severity === "medium").length, low: findings.filter(f => f.severity === "low").length }, generatedAt: new Date().toISOString() };
}

function readPackageJson(path: string): Record<string, unknown> {
  if (!existsSync(path)) throw new Error("package.json not found; this MVP supports Node.js projects");
  try {
    const value: unknown = JSON.parse(readFileSync(path, "utf8"));
    if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Invalid manifest");
    return value as Record<string, unknown>;
  } catch { throw new Error("package.json must contain a valid JSON object"); }
}
function asRecord(value: unknown): Record<string, unknown> { return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {}; }
function detectPackageManager(projectPath: string): string { if (existsSync(join(projectPath, "pnpm-lock.yaml"))) return "pnpm"; if (existsSync(join(projectPath, "yarn.lock"))) return "yarn"; if (existsSync(join(projectPath, "bun.lock")) || existsSync(join(projectPath, "bun.lockb"))) return "bun"; return existsSync(join(projectPath, "package-lock.json")) ? "npm" : "unknown"; }
function detectFramework(dependencies: Record<string, unknown>): string | undefined { if ("next" in dependencies) return "Next.js"; if ("react" in dependencies) return "React"; if ("vite" in dependencies) return "Vite"; if ("express" in dependencies) return "Express"; return undefined; }
