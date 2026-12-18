// usage: node tools/smoke-check.ts [<base>]
// Asks a site, boppin.de unless told otherwise, the smoke check's GETs (smoke.ts) and fails unless
// every one is answered as this checkout says. Run from the commit that is live. The deploy runs it last.
import { execFile } from "node:child_process";
import { readFile } from "node:fs/promises";
import { setTimeout as wait } from "node:timers/promises";
import { promisify } from "node:util";
import { CURL_WRITE_OUT, curlAnswer, smokeChecks, type Check, type Get } from "./smoke.ts";
import { stderrOf } from "./stderr.ts";

// A deploy takes a moment to answer everywhere, so a failed round is asked again for about a minute.
const TRY_FOR_MS = 60_000;
const BETWEEN_TRIES_MS = 5_000;
const ANSWER_WITHIN_S = 10;
// curl with a browser's user agent, as live-checks.py asks: boppin.de's bot challenge answers 403 to
// curl's own user agent, and to Node's fetch whatever user agent it sends.
const USER_AGENT =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15";

const base = (process.argv[2] ?? "https://boppin.de").replace(/\/$/, "");
const inRepo = (path: string) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

// The Worker's tests keep the saved answer in step with the Catalog (root CLAUDE.md, "Saved answers");
// the Catalog itself imports without file extensions, which Node can't load.
const saved = JSON.parse(await inRepo("libs/catalog/answers/saved/v1/music-apps/DE.json")) as {
  body: { musicApps: { id: string }[] };
};
const expected = {
  musicApps: saved.body.musicApps.map((musicApp) => musicApp.id),
  claimFile: await inRepo("website/public/.well-known/apple-app-site-association"),
};

const curl = promisify(execFile);
const get: Get = async (path) => {
  const asked = await curl("curl", [
    "-sS",
    "--max-time",
    String(ANSWER_WITHIN_S),
    "-A",
    USER_AGENT,
    "-w",
    CURL_WRITE_OUT,
    `${base}${path}`,
  ]).catch((error: Error) => {
    const said = stderrOf(error).trim();
    throw new Error(said === "" ? error.message : said);
  });
  return curlAnswer(asked.stdout);
};

const failedOf = (checks: Check[]) => checks.filter((check) => !check.passed);

const started = Date.now();
let checks = await smokeChecks(get, expected);
while (failedOf(checks).length > 0 && Date.now() - started + BETWEEN_TRIES_MS < TRY_FOR_MS) {
  console.log(
    `Not yet (${failedOf(checks)
      .map((check) => `${check.name}: ${check.detail}`)
      .join("; ")}). Asking again in ${BETWEEN_TRIES_MS / 1000} s.`,
  );
  await wait(BETWEEN_TRIES_MS);
  checks = await smokeChecks(get, expected);
}

for (const check of checks) console.log(`[${check.passed ? "PASS" : "FAIL"}] smoke · ${check.name}: ${check.detail}`);
const failed = failedOf(checks);
if (failed.length > 0) {
  const message = `${base} failed the smoke check for ${Math.round((Date.now() - started) / 1000)} s: ${failed.map((check) => `${check.name}: ${check.detail}`).join("; ")}`;
  // A workflow command, so the run's page shows the problem as an error; %, CR and LF would end it.
  const escaped = message.replaceAll("%", "%25").replaceAll("\r", "%0D").replaceAll("\n", "%0A");
  console.log(`::error title=Smoke check::${escaped}`);
  process.exitCode = 1;
}
