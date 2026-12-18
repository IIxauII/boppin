import { execFile } from "node:child_process";
import { promisify } from "node:util";

/** Runs a command without a shell; rejects when it fails, with what it wrote on the error (`stderrOf`). */
// oxlint-disable-next-line typescript/strict-void-return -- promisify takes execFile's own promise version, so the process it returns isn't dropped.
export const run = promisify(execFile);
