import { existsSync, readFileSync } from "node:fs";
import { LONGEST_COMMENT, longComments } from "./comment-length.ts";
import { run } from "./run.ts";

const REPO = new URL("../", import.meta.url);

// Pages other sites served, kept as they came.
const RECORDED = "worker/test/fixtures/";

const { stdout } = await run("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard"], {
  cwd: REPO,
  maxBuffer: 16 * 1024 * 1024,
});
for (const path of new Set(stdout.split("\0"))) {
  const file = new URL(encodeURI(path), REPO);
  if (path === "" || path.startsWith(RECORDED) || !existsSync(file)) continue;
  for (const { line, length } of longComments(path, readFileSync(file, "utf8"))) {
    console.error(
      `${path}:${line}: a comment of ${length} lines. Keep only the why, in ${LONGEST_COMMENT} lines at most.`,
    );
    process.exitCode = 1;
  }
}
