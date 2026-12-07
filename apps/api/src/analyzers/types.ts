import type { Finding } from "../types.js";

export interface ProjectContext {
  projectPath: string;
  packageJson: Record<string, unknown>;
}

export interface Analyzer {
  name: string;
  analyze(context: ProjectContext): Finding[];
}
