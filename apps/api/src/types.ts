export type FindingSeverity = "low" | "medium" | "high";
export type FindingCategory = "dependency" | "quality" | "performance" | "security";

export interface Finding {
  id: string;
  title: string;
  severity: FindingSeverity;
  category: FindingCategory;
  explanation: string;
  recommendation: string;
  source: string;
  evidence: string;
}

export interface OptimizationReport {
  projectPath: string;
  detected: { language: string; packageManager: string; framework?: string };
  findings: Finding[];
  summary: { total: number; high: number; medium: number; low: number };
  generatedAt: string;
  warnings?: string[];
}
