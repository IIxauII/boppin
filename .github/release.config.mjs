// Both boppin apps' release workflows read this in their dry run (workflows/release-version.yml), each
// through its folder's release.config.mjs: only merges that touch the app's folder count, and only
// their titles' types decide the next version (#33).
export default {
  branches: ["main"],
  extends: "semantic-release-monorepo",
  // No notes, no publishing: the workflow asks only for the number.
  plugins: [
    [
      "@semantic-release/commit-analyzer",
      {
        // The first rule matches every commit and releases nothing, so no commit falls through to
        // the default rules, where "BREAKING CHANGE" raises the first number. It must stay first:
        // the analyzer lets a later matching rule replace an earlier one's answer, even with false.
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
