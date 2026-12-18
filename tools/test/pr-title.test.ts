import { describe, expect, it } from "vitest";
import { titleProblem } from "../pr-title.ts";

describe("a PR title", () => {
  it.each(["feat: Share a bop from the iOS app", "fix(ios): Keep the Share entry's version in step"])(
    "passes when typed: %s",
    (title) => {
      expect(titleProblem(title)).toBeUndefined();
    },
  );

  it.each([
    "Delete the old BopObject class in a v5 migration",
    'Revert "feat: Share a bop from the iOS app"',
    "Feat: Share a bop",
    "feature: Share a bop",
    "feat:Share a bop",
    "feat(): Share a bop",
    "feat: ",
  ])("fails when untyped, and says how to type it: %s", (title) => {
    expect(titleProblem(title)).toContain("<type>(<scope>): <what changes>");
  });

  it.each(["feat!: Drop iOS 26", "fix(android)!: Read old saved bops"])(
    "fails with a !, and says to drop it: %s",
    (title) => {
      expect(titleProblem(title)).toContain("Drop the !");
    },
  );
});
