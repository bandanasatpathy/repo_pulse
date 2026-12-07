import { existsSync, lstatSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { analyzeProject } from "../analyzers/projectAnalyzer.js";
import type { OptimizationReport } from "../types.js";

export function runAnalysis(projectPath: string): OptimizationReport {
  const { path, apps } = discoverProjects(projectPath);
  if (!apps.length) return analyzeProject(path);
  return combineReports(path, apps.map(analyzeProject));
}

export function discoverProjects(projectPath: string) {
  const absolutePath = resolve(projectPath);
  let isDirectory = false;
  try { isDirectory = statSync(absolutePath).isDirectory(); } catch { /* invalid path */ }
  if (!isDirectory) throw new Error("Project path must be an existing directory");
  const apps = existsSync(join(absolutePath, "package.json")) ? [] : readdirSync(absolutePath, { withFileTypes: true })
    .filter(entry => entry.isDirectory() && entry.name !== "node_modules" && !entry.name.startsWith("."))
    .map(entry => join(absolutePath, entry.name))
    .filter(path => lstatSync(join(path, "package.json"), { throwIfNoEntry: false })?.isFile())
    .sort();
  return { path: absolutePath, apps };
}

export function combineReports(path: string, reports: OptimizationReport[], warnings: string[] = []): OptimizationReport {
  const priority = { high: 0, medium: 1, low: 2 };
  const findings = reports.flatMap(report => {
    const app = relative(path, report.projectPath);
    return report.findings.map(finding => ({ ...finding, id: `${app}:${finding.id}`, source: `${app} / ${finding.source}` }));
  }).sort((a, b) => priority[a.severity] - priority[b.severity]);
  const summary = { total: findings.length, high: 0, medium: 0, low: 0 };
  for (const finding of findings) summary[finding.severity]++;
  return { projectPath: path, detected: { language: "JavaScript/TypeScript", framework: `${reports.length} apps scanned`, packageManager: [...new Set(reports.map(report => report.detected.packageManager))].join(", ") }, findings, summary, generatedAt: new Date().toISOString(), warnings };
}
