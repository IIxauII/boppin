export default {
  branches: ["main"],
  extends: "semantic-release-monorepo",
  plugins: [
    [
      "@semantic-release/commit-analyzer",
      {
        // The first rule keeps every commit from the default rules, where "BREAKING CHANGE" raises the
        // first number, and has to stay first: a later matching rule replaces an earlier one's answer,
        // even with false.
        releaseRules: [
          { release: false },
          { type: "feat", release: "minor" },
          { type: "fix", release: "patch" },
          { type: "perf", release: "patch" },
        ],
      },
    ],
  ],
};
