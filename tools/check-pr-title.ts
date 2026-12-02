// usage: node tools/check-pr-title.ts <title>
import { titleProblem } from "./pr-title.ts";

const title = process.argv[2] ?? "";
const problem = titleProblem(title);
if (problem === undefined) {
  console.log(`Typed: ${title}`);
} else {
  // A workflow command, so the run's page shows the problem as an error; %, CR and LF would end it.
  const escaped = `${problem} Retitle the PR (gh pr edit <number> --title "…") and this check runs again.`.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
  console.log(`::error title=PR title::${escaped}`);
  process.exitCode = 1;
}
