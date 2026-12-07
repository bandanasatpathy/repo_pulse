import { runAnalysis } from "./services/analysisService.js";
import { registryScan } from "./services/registryScan.js";

const report = await registryScan(runAnalysis(process.argv[2] ?? "../.."));
console.log(JSON.stringify(report, null, 2));
