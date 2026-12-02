// What each type releases: docs/development.md, "Pull requests".
const types = ["feat", "fix", "perf", "chore", "refactor", "docs", "test", "ci", "build", "style", "revert"];

const typeAndScope = `^(${types.join("|")})(\\([^()\\s]+\\))?`;
const typed = new RegExp(`${typeAndScope}: \\S`);
const breaking = new RegExp(`${typeAndScope}!:`);

const howToType =
  'Type the PR title as "<type>(<scope>): <what changes>", the scope optional, for example ' +
  '"fix(ios): Keep the Share entry\'s version in step". ' +
  `Types: ${types.join(", ")}. ` +
  "feat releases a new middle number of each boppin app it changes, fix and perf a new last number; " +
  "the others release nothing. A revert that should release is titled fix.";

export function titleProblem(title: string): string | undefined {
  if (breaking.test(title)) {
    return `"${title}" marks a breaking change with !. Drop the !: no title raises a boppin app's first number. ${howToType}`;
  }
  if (!typed.test(title)) {
    return `"${title}" is not typed. ${howToType}`;
  }
  return undefined;
}
