// PROTOTYPE for #483: vitest and Playwright build the browser scripts before any test reads them.
import { execFileSync } from "node:child_process";

export default function setup(): void {
  execFileSync("node", [new URL("./browser.ts", import.meta.url).pathname, process.env.SENT ?? "inside"], { stdio: "inherit" });
}
