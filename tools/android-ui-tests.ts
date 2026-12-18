import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { testsWithSecondTry } from "./second-try.ts";

const [title, ...asked] = process.argv.slice(2);
if (title === undefined) {
  console.error("usage: node tools/android-ui-tests.ts <title> [Gradle arguments]");
  process.exit(2);
}

const android = fileURLToPath(new URL("../android/", import.meta.url));
const gradle = (only: readonly string[]) =>
  spawnSync("./gradlew", ["connectedDebugAndroidTest", ...asked, ...only], { cwd: android, stdio: "inherit" }).status ??
  1;
const wait = (seconds: number) => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, seconds * 1000);
};
// On a slow runner a first launch has outlasted a test's wait, so a failed test gets a second try.
process.exit(testsWithSecondTry(android, title, gradle, console.log, wait));
