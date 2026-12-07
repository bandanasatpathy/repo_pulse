import { combineReports, discoverProjects } from "./analysisService.js";
import { analyzeProject } from "../analyzers/projectAnalyzer.js";
import { relative } from "node:path";
import { registryScan } from "./registryScan.js";
import { validateProjectAccess } from "./projectAccess.js";
import { githubUrl, withGithubCheckout } from "./githubCheckout.js";

async function scan(path: string) {
    const project = discoverProjects(path);
    if (!project.apps.length) {
      return registryScan(analyzeProject(project.path));
    } else {
      const results = await Promise.allSettled(project.apps.slice(0, 5).map(async app => registryScan(analyzeProject(validateProjectAccess(app, project.path)))));
      const warnings = project.apps.length > 5 ? ["Scanned the first 5 apps in this folder."] : [];
      const reports = results.flatMap((result, index) => {
        const app = relative(project.path, project.apps[index]);
        if (result.status === "rejected") { warnings.push(`${app}: scan failed`); return []; }
        warnings.push(...result.value.warnings.map(message => `${app}: ${message}`));
        return [result.value];
      });
      if (!reports.length) throw new Error("No child app could be scanned. Check that their package.json files are valid.");
      return combineReports(project.path, reports, warnings);
    }
}

process.once("message", async (path: string) => {
  try {
    const url = githubUrl(path);
    const report = url ? await withGithubCheckout(url, scan) : await scan(validateProjectAccess(path));
    process.send?.({ report: url ? { ...report, projectPath: path } : report });
  }
  catch (error) { process.send?.({ error: error instanceof Error ? error.message : "Analysis failed" }); }
  process.disconnect();
});
