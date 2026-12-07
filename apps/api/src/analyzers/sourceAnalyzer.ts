import { readdirSync, readFileSync, lstatSync } from "node:fs";
import { join, relative } from "node:path";
import type { Analyzer } from "./types.js";
import type { Finding } from "../types.js";

export const sourceAnalyzer: Analyzer = {
  name: "source-patterns",
  analyze({ projectPath }) {
    const findings: Finding[] = [];
    let files = 0;
    let bytes = 0;
    function walk(path: string, depth = 0) {
      if (depth > 8 || files >= 200 || bytes > 2_000_000) return;
      for (const entry of readdirSync(path, { withFileTypes: true })) {
        if (files >= 200 || bytes > 2_000_000) break;
        const full = join(path, entry.name);
        if (entry.isSymbolicLink()) continue;
        if (entry.isDirectory()) {
          if (!["node_modules", ".git", "dist", "build", "coverage", "data"].includes(entry.name)) walk(full, depth + 1);
        } else if (/\.(?:[cm]?[jt]sx?)$/.test(entry.name)) {
          const size = lstatSync(full).size;
          if (size > 100_000) continue;
          files++; bytes += size;
          const lines = readFileSync(full, "utf8").split(/\r?\n/);
          lines.forEach((line, index) => {
            if (/\beval\s*\(/.test(line)) findings.push({ id: `eval-${relative(projectPath, full)}-${index + 1}`, title: "Review dynamic code evaluation", severity: "medium", category: "security", source: `${relative(projectPath, full)}:${index + 1}`, evidence: "Pattern eval(...) detected; manual review required", explanation: "Evaluating untrusted text can execute arbitrary code. A text match may also occur in comments or strings.", recommendation: "Trace the input source. Replace data parsing with JSON.parse and explicit validation where possible." });
          });
          if (lines.length > 500) findings.push({ id: `large-file-${relative(projectPath, full)}`, title: "Large source file", severity: "low", category: "quality", source: relative(projectPath, full), evidence: `${lines.length} lines`, explanation: "A large file may mix responsibilities; generated files can also trigger this heuristic.", recommendation: "Review responsibilities and extract cohesive modules if this improves readability." });
        }
      }
    }
    walk(projectPath);
    return findings;
  }
};
