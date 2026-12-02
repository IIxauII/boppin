// A PR's title becomes its squash commit's title on main, and the release workflows read the type
// from it: feat raises an app's middle number, fix and perf the last, the rest release nothing.
const types = ["feat", "fix", "perf", "chore", "refactor", "docs", "test", "ci", "build", "style", "revert"];

const typed = new RegExp(`^(${types.join("|")})(\\([^()\\s]+\\))?: \\S`);
const breaking = new RegExp(`^(${types.join("|")})(\\([^()\\s]+\\))?!:`);

const shape =
  'Type the PR title as "<type>(<scope>): <what changes>", the scope optional, for example ' +
  '"fix(ios): Keep the Share entry\'s version in step". ' +
  `Types: ${types.join(", ")}. ` +
  "feat releases a new middle number of the app it touches, fix and perf a new last number; " +
  "the others release nothing. A revert that should release is titled fix.";

export function titleProblem(title: string): string | undefined {
  // Only the owner raises an app's first number, by a release run started by hand, so a title
  // never marks a breaking change.
  if (breaking.test(title)) {
    return `"${title}" marks a breaking change with !. Drop the !: no title raises an app's first number. ${shape}`;
  }
  if (!typed.test(title)) {
    return `"${title}" is not typed. ${shape}`;
  }
  return undefined;
}
