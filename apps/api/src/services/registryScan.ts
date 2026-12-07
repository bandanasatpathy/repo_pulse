import { readFileSync } from "node:fs";
import { join } from "node:path";
import { valid, gt, satisfies } from "semver";
import type { OptimizationReport } from "../types.js";
import { readLockedVersions } from "./lockfileReader.js";

export async function registryScan(report: OptimizationReport, request = fetch) {
  const warnings: string[] = [];
  let versions: Record<string, string[]> = {};
  const direct: Record<string, string> = {};
  try {
    versions = readLockedVersions(report.projectPath);
    const manifest = JSON.parse(readFileSync(join(report.projectPath, "package.json"), "utf8"));
    const manifests = [manifest];
    try {
      const lock = JSON.parse(readFileSync(join(report.projectPath, "package-lock.json"), "utf8"));
      for (const [path, entry] of Object.entries(lock.packages ?? {})) if (path && !path.includes("node_modules/")) manifests.push(entry);
    } catch { /* workspace metadata is optional */ }
    const declared = Object.assign({}, ...manifests.map(item => ({ ...item.dependencies, ...item.devDependencies, ...item.optionalDependencies })));
    for (const name of Object.keys(declared)) {
      if (versions[name]?.length === 1) direct[name] = versions[name][0];
      else if (versions[name]?.length > 1) warnings.push(`Latest-version comparison skipped for ${name}: multiple resolved versions.`);
    }
  } catch { warnings.push("Registry checks skipped: a readable npm, pnpm, or Yarn lockfile is required."); }
  const names = Object.keys(versions);
  if (names.length > 500) warnings.push("Vulnerability scan limited to the first 500 public package names.");
  const selected = names.slice(0, 500);
  if (selected.length) {
    try {
      const response = await request("https://registry.npmjs.org/-/npm/v1/security/advisories/bulk", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(Object.fromEntries(selected.map(name => [name, versions[name]]))), signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw new Error();
      const advisories = await response.json() as Record<string, { id: number; title: string; severity: string; vulnerable_versions: string; patched_versions?: string; url: string }[]>;
      for (const name of selected) for (const advisory of advisories[name] ?? []) {
        const affected = versions[name].filter(version => satisfies(version, advisory.vulnerable_versions));
        if (!affected.length) continue;
        const locations: string[] = [];
        try {
          const lock = JSON.parse(readFileSync(join(report.projectPath, "package-lock.json"), "utf8"));
          for (const [path, entry] of Object.entries(lock.packages ?? {})) if (path.split("node_modules/").pop() === name && affected.includes((entry as { version: string }).version)) locations.push(path);
        } catch { /* non-npm lockfiles still carry resolved-version evidence */ }
        report.findings.push({ id: `advisory-${advisory.id}-${name}`, title: `${name}: ${advisory.title}`, category: "security", severity: ["critical", "high"].includes(advisory.severity) ? "high" : advisory.severity === "moderate" ? "medium" : "low", source: "npm advisory registry", evidence: `Lockfile versions ${affected.join(", ")}; affected range ${advisory.vulnerable_versions}; ${advisory.url}${locations.length ? `; locations: ${locations.join(", ")}` : ""}`, explanation: "A resolved version matches a published advisory. Review its applicability to your application.", recommendation: `Review ${advisory.url}. ${advisory.patched_versions ? `Registry patched range: ${advisory.patched_versions}. ` : ""}Upgrade this package or its parent dependency to a reviewed unaffected release, then run tests.` });
      }
    } catch { warnings.push("Vulnerability lookup failed or timed out; security coverage is incomplete."); }
    const checks = Object.entries(direct).filter(([name]) => selected.includes(name)).slice(0, 20);
    if (Object.keys(direct).length > 20) warnings.push("Latest-version checks limited to 20 root dependencies.");
    for (let offset = 0; offset < checks.length; offset += 5) await Promise.all(checks.slice(offset, offset + 5).map(async ([name, installed]) => {
      try {
        const response = await request(`https://registry.npmjs.org/${encodeURIComponent(name)}/latest`, { signal: AbortSignal.timeout(3000) });
        if (!response.ok) throw new Error();
        const metadata = await response.json() as { version: string };
        if (valid(metadata.version) && gt(metadata.version, installed)) report.findings.push({ id: `outdated-${name}`, title: `${name} has a newer release`, severity: "low", category: "dependency", source: "npm registry", evidence: `Lockfile: ${installed}; latest: ${metadata.version}`, explanation: "A newer stable release exists; it may contain breaking changes.", recommendation: `Review the changelog for ${metadata.version} and test a deliberate upgrade.` });
      } catch { warnings.push(`Latest-version lookup unavailable for ${name}.`); }
    }));
  }
  const order = { high: 0, medium: 1, low: 2 };
  report.findings.sort((a, b) => order[a.severity] - order[b.severity]);
  report.summary = { total: report.findings.length, high: 0, medium: 0, low: 0 };
  for (const finding of report.findings) report.summary[finding.severity]++;
  return { ...report, warnings };
}
