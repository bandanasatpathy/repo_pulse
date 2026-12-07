import { existsSync } from "node:fs";
import { join } from "node:path";
import type { Analyzer } from "./types.js";
import type { Finding } from "../types.js";

export const dependencyAnalyzer: Analyzer = {
  name: "dependency-hygiene",
  analyze({ projectPath, packageJson }) {
    const findings: Finding[] = [];
    for (const section of ["dependencies", "devDependencies"] as const) {
      const deps = packageJson[section];
      if (!deps || typeof deps !== "object" || Array.isArray(deps)) continue;
      for (const [name, version] of Object.entries(deps)) {
        if (typeof version === "string" && /^(http|git):\/\//i.test(version)) findings.push({ id: `insecure-${section}-${name}`, title: `Unencrypted dependency source for ${name}`, severity: "high", category: "security", source: "package.json", evidence: `${section}.${name} uses an unencrypted protocol`, explanation: "An unencrypted dependency download can be altered in transit.", recommendation: "Use a trusted HTTPS source and review the resolved dependency integrity." });
        if (typeof version === "string" && ["*", "latest", ""].includes(version.trim())) findings.push({ id: `unbounded-${section}-${name}`, title: `Unbounded version for ${name}`, severity: "medium", category: "dependency", source: "package.json", evidence: `${section}.${name} = ${JSON.stringify(version)}`, explanation: "A future install can select an unexpected release when a lockfile is regenerated.", recommendation: "Choose a reviewed version range and commit the package manager lockfile." });
      }
    }
    if (!["package-lock.json", "npm-shrinkwrap.json", "pnpm-lock.yaml", "yarn.lock", "bun.lock", "bun.lockb"].some(file => existsSync(join(projectPath, file)))) findings.push({ id: "missing-lockfile", title: "No root lockfile detected", severity: "low", category: "dependency", source: "filesystem", evidence: "No supported lockfile found in project root", explanation: "The root folder does not record resolved dependency versions. A parent workspace may manage them.", recommendation: "Check whether a parent workspace supplies a lockfile. Otherwise generate and commit one with your package manager." });
    return findings;
  }
};
