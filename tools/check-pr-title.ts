import { titleProblem } from "./pr-title.ts";

const title = process.argv[2] ?? "";
const problem = titleProblem(title);
if (problem === undefined) {
  console.log(`Typed: ${title}`);
} else {
  const message = `${problem} Retitle the PR (gh pr edit <number> --title "…") and this check runs again.`;
  // A raw %, CR or LF would break the workflow command.
  const escaped = message.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
  console.log(`::error title=PR title::${escaped}`);
  process.exitCode = 1;
}
