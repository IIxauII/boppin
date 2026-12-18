// usage: node tools/android-ui-tests.ts <title> [Gradle arguments]
// The UI tests of the Android Screens and Android Devices workflows: connectedDebugAndroidTest with the arguments, and
// each test that failed run once more (tools/second-try.ts), since on a slow runner a first launch has outlasted a
// test's wait. <title> heads the warning that names a test that passed only on its second try.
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
// Blocks the thread, as spawnSync does: nothing else runs meanwhile.
const wait = (seconds: number) => {
  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, seconds * 1000);
};
process.exit(testsWithSecondTry(android, title, gradle, console.log, wait));
