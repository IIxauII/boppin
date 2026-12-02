// usage: node tools/compare/main.ts <references-dir> <screens-dir> <diff-out-dir>
// Run by a Screens workflow after its UI tests: exits 1 when a screen isn't the same as its reference.
import { compareScreens, reportLines } from "./compare.ts";

const [references, screens, out] = process.argv.slice(2);
if (references === undefined || screens === undefined || out === undefined) {
  console.error("usage: node tools/compare/main.ts <references-dir> <screens-dir> <diff-out-dir>");
  process.exit(2);
}

const report = await compareScreens({ references, screens, out });
const lines = reportLines(report);
for (const line of lines) console.log(line);
if (!report.passed) {
  // A workflow command, so the run's page shows the outcome as an error.
  console.log(`::error title=Screens::${lines.at(-1)}`);
  process.exitCode = 1;
}
