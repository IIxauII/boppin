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
  console.log(`::error title=Screens::${lines.at(-1)}`);
  process.exitCode = 1;
}
