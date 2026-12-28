// GETs alone: a paste would ask the music apps and store a bop on every deploy.
import { field } from "./json.ts";

export interface Answer {
  readonly status: number;
  readonly contentType: string | null;
  readonly body: string;
  readonly challenged: boolean;
}

export const CURL_WRITE_OUT = "\n%{http_code}\n%{content_type}\n%header{cf-mitigated}";

export function curlAnswer(output: string): Answer {
  const lines = output.split("\n");
  const challenge = lines.pop();
  const contentType = lines.pop();
  const status = lines.pop();
  return {
    status: Number(status),
    contentType: contentType === undefined || contentType === "" ? null : contentType,
    body: lines.join("\n"),
    challenged: challenge === "challenge",
  };
}

export type Get = (path: string) => Promise<Answer>;

export interface Expected {
  readonly musicApps: readonly string[];
  readonly claimFile: string;
}

export interface Check {
  readonly name: string;
  readonly passed: boolean;
  readonly detail: string;
}

type Outcome = Pick<Check, "passed" | "detail">;

const LANDING = "/";
const MUSIC_APPS = "/api/v1/music-apps";
const CLAIM_FILE = "/.well-known/apple-app-site-association";

const PASTE_FORM = /<form\b[^>]*\bclass="convert"/u;
const PASTE_BOX = /<input\b[^>]*\bid="url"/u;

async function check(get: Get, name: string, path: string, read: (answer: Answer) => Outcome): Promise<Check> {
  try {
    const answer = await get(path);
    const refused = answer.challenged ? "from the bot challenge, not the site: nothing was checked" : "not 200";
    const outcome = answer.status === 200 ? read(answer) : { passed: false, detail: refused };
    return { name, passed: outcome.passed, detail: `GET ${path} -> ${answer.status}, ${outcome.detail}` };
  } catch (error) {
    return {
      name,
      passed: false,
      detail: `GET ${path} got no answer: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}

function landing(answer: Answer): Outcome {
  const form = PASTE_FORM.test(answer.body) && PASTE_BOX.test(answer.body);
  return { passed: form, detail: form ? "with the paste form" : "without the paste form" };
}

function musicApps(expected: readonly string[]): (answer: Answer) => Outcome {
  return (answer) => {
    let named: unknown;
    try {
      named = field(JSON.parse(answer.body), "musicApps");
    } catch {
      return { passed: false, detail: "not JSON" };
    }
    if (!Array.isArray(named)) return { passed: false, detail: "with no musicApps list" };
    const ids = named.map((musicApp: unknown) => String(field(musicApp, "id")));
    const missing = expected.filter((id) => !ids.includes(id)).toSorted();
    const unknown = [...new Set(ids.filter((id) => !expected.includes(id)))].toSorted();
    const twice = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))].toSorted();
    if (missing.length === 0 && unknown.length === 0 && twice.length === 0)
      return { passed: true, detail: `naming the Catalog's ${expected.length} music apps` };
    const problems = [
      missing.length > 0 ? `missing ${missing.join(", ")}` : "",
      unknown.length > 0 ? `not in the Catalog ${unknown.join(", ")}` : "",
      twice.length > 0 ? `twice ${twice.join(", ")}` : "",
    ];
    return { passed: false, detail: `against this checkout's Catalog: ${problems.filter(Boolean).join("; ")}` };
  };
}

function claimFile(expected: string): (answer: Answer) => Outcome {
  return (answer) => {
    if (answer.contentType !== "application/json")
      return {
        passed: false,
        detail: `Content-Type ${answer.contentType}, not the application/json its _headers line sets`,
      };
    const same = answer.body === expected;
    return {
      passed: same,
      detail: same ? "this checkout's file, with the Content-Type its _headers line sets" : "not this checkout's file",
    };
  };
}

export function smokeChecks(get: Get, expected: Expected): Promise<Check[]> {
  return Promise.all([
    check(get, "landing page", LANDING, landing),
    check(get, "music apps", MUSIC_APPS, musicApps(expected.musicApps)),
    check(get, "static file", CLAIM_FILE, claimFile(expected.claimFile)),
  ]);
}
