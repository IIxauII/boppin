// usage: node tools/appearance/main.ts <port>
// Turns the booted simulator light or dark for a UI test that asks (appearance.ts), until stopped, logging each
// request. For the iOS Screens workflow, on its Mac runner: `booted` is the one simulator the job boots.
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { startAppearance } from "./appearance.ts";

const [port] = process.argv.slice(2);
if (port === undefined) {
  console.error("usage: node tools/appearance/main.ts <port>");
  process.exit(2);
}

const run = promisify(execFile);
const appearance = await startAppearance({
  port: Number(port),
  set: async (theme) => {
    await run("xcrun", ["simctl", "ui", "booted", "appearance", theme]);
  },
  log: (line) => console.log(line),
});
console.log(`Turning the booted simulator light or dark at ${appearance.url}/appearance/<light or dark>`);
