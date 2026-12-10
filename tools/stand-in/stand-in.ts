import { type ChildProcess, spawn } from "node:child_process";
import { appendFile, readdir, readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import type { AddressInfo } from "node:net";
import { basename, join, resolve, sep } from "node:path";

/** A saved or hand-written answer: `libs/<subject>/answers/<saved or by-hand>/v<N>/…` (root CLAUDE.md, "Saved answers"). */
type SavedAnswer = Answered | DropsConnection;

interface Answered {
  request: string;
  country?: string;
  status: number;
  /** Hand-written only: how long the stand-in holds the answer, so a UI test sees the boppin app wait for it. */
  holdSeconds?: number;
  body: unknown;
  dropsConnection?: undefined;
}

/** Hand-written only: no answer, the connection closed, so a UI test sees the boppin app with no connection. */
interface DropsConnection {
  request: string;
  country?: string;
  dropsConnection: true;
}

/** An answer and its name, `<library>/<path in saved/ or by-hand/ without .json>`, such as `paste/v1/bops/not-a-song`. */
interface NamedAnswer {
  name: string;
  answer: SavedAnswer;
}

// PROTOTYPE for #262, never merged: what a UI test of the motion sets through `GET /prototype?…`, so one test
// run films each scene with its own wait. `hold` is the seconds every bop answer without a hold of its own is held,
// `answer` the answer a paste that names none gets, `record` the name of a video of the booted simulator to start
// in the folder PROTOTYPE_VIDEOS names, and `stop` ends that video.
// `wait` is held until a later `go`: the boppin app asks it and opens its Claimed link at the answer. `cold=<link>`
// launches the boppin app on the booted simulator with that Claimed link to open at once, as no UI test can: a
// test's own launch holds the app for seconds before its first frame; with `plain` the link's screen is there with
// no push. `mark=<label>&in=<s>&for=<s>&fps=<n>` writes
// a line into the video's `.marks` file: frames worth a closer look start `in` seconds from now.
const prototype: {
  hold: number;
  answer: string | null;
  recording: ChildProcess | null;
  name: string;
  started: number;
  waiting: (() => void)[];
} = { hold: 0, answer: null, recording: null, name: "", started: 0, waiting: [] };

async function prototypeControl(query: URLSearchParams): Promise<string> {
  const hold = query.get("hold");
  if (hold !== null) prototype.hold = Number(hold) || 0;
  if (query.has("answer")) prototype.answer = query.get("answer") || null;
  if (query.has("stop") || query.has("record")) await stopRecording();
  const name = query.get("record");
  if (name !== null && /^[a-z0-9-]+$/.test(name)) await startRecording(name);
  const label = query.get("mark");
  if (label !== null && /^[a-z0-9-]+$/.test(label) && prototype.recording !== null) {
    const start = Math.max(0, (Date.now() - prototype.started) / 1000 + Number(query.get("in") ?? 0));
    const line = `${start.toFixed(2)} ${Number(query.get("for") ?? 3)} ${Number(query.get("fps") ?? 12)} ${label}\n`;
    await appendFile(join(process.env.PROTOTYPE_VIDEOS ?? ".", `${prototype.name}.marks`), line);
  }
  if (query.has("go")) {
    for (const answer of prototype.waiting.splice(0)) answer();
  }
  const link = query.get("cold");
  if (link !== null) {
    const environment = {
      ...process.env,
      SIMCTL_CHILD_PROTOTYPE: "YES",
      SIMCTL_CHILD_PROTOTYPE_CLAIM: link,
      SIMCTL_CHILD_PROTOTYPE_CLAIM_AFTER: "0",
      SIMCTL_CHILD_PROTOTYPE_CLAIM_PUSH: query.has("plain") ? "plain" : "",
    };
    spawn("xcrun", ["simctl", "launch", "--terminate-running-process", "booted", process.env.PROTOTYPE_BUNDLE_ID ?? "boppin"], { stdio: "ignore", env: environment }).once("error", () => {});
  }
  if (query.has("wait")) await new Promise<void>((answer) => prototype.waiting.push(answer));
  return `hold ${prototype.hold}, answer ${prototype.answer}, recording ${prototype.recording !== null}`;
}

/** Answers once simctl says it records, or after 8 s. */
function startRecording(name: string): Promise<void> {
  const file = join(process.env.PROTOTYPE_VIDEOS ?? ".", `${name}.mp4`);
  const recording = spawn("xcrun", ["simctl", "io", "booted", "recordVideo", "--codec=h264", "--force", file], { stdio: ["ignore", "ignore", "pipe"] });
  prototype.recording = recording;
  prototype.name = name;
  prototype.started = Date.now();
  return new Promise((done) => {
    const timer = setTimeout(done, 8000);
    const started = () => {
      clearTimeout(timer);
      prototype.started = Date.now();
      done();
    };
    recording.stderr.on("data", (said: Buffer) => {
      if (said.toString().includes("Recording started")) started();
    });
    recording.once("error", started);
    recording.once("exit", started);
  });
}

/** SIGINT, so simctl finishes the file instead of leaving it unplayable. */
function stopRecording(): Promise<void> {
  const recording = prototype.recording;
  prototype.recording = null;
  if (recording === null || recording.exitCode !== null) return Promise.resolve();
  return new Promise((done) => {
    const timer = setTimeout(done, 15000);
    recording.once("exit", () => {
      clearTimeout(timer);
      done();
    });
    recording.kill("SIGINT");
  });
}

/** The host of a pasted link that names an answer, for a request several answers share. */
const NAMING_HOST = "stand-in.test";

export interface StandInOptions {
  /** Folders whose `.json` files, at any depth, are answers. */
  answers: string[];
  /**
   * Folders of answers given only to a request that names one, never in place of a missing answer: the
   * hand-written ones, some of which hold no country and would otherwise answer for every country.
   */
  namedOnly?: string[];
  /** The country the Worker would read from the request, for answers that depend on it. */
  country?: string;
  /** 0 picks a free port. */
  port?: number;
  log?: (line: string) => void;
}

export interface StandIn {
  url: string;
  close(): Promise<void>;
}

/**
 * Serves the answers on 127.0.0.1 and ::1 in the Worker's place, matched by method, path and country, logging each
 * request with the time it came.
 * A request several answers share, such as every paste's `POST /api/v1/bops`, gets the first of them in
 * folder and path order, unless its body's `text` is a link to `https://stand-in.test/<name>`: a UI test
 * pastes one to reach a refusal or a bop, saved or, from `namedOnly`, hand-written, or types
 * `stand-in.test/<name>` to reach Suggestions. Typed words name the saved answer whose file is named for
 * them (`wordsIn`), for a picture whose Paste box shows them. A GET has no body to name an answer, so a hand-written answer
 * for a GET no saved answer has in any country, such as a bop read under a share ID of its own, answers it.
 * A hand-written answer with `holdSeconds` is held that long; one with `dropsConnection` is never answered.
 */
export async function startStandIn(options: StandInOptions): Promise<StandIn> {
  const country = options.country ?? "DE";
  const answers = (await Promise.all(options.answers.map(answersIn))).flat();
  const namedOnly = (await Promise.all((options.namedOnly ?? []).map(answersIn))).flat();
  const log = (line: string) => options.log?.(`${new Date().toISOString().slice(11, 23)} ${line}`);
  const answer = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    const asked = `${request.method} ${request.url}`;
    if (request.url?.startsWith("/prototype?")) {
      const said = await prototypeControl(new URL(request.url, "http://stand-in.test").searchParams);
      log(`prototype: ${said}`);
      response.writeHead(200, { "Content-Type": "text/plain; charset=utf-8" });
      response.end(said);
      return;
    }
    const text = textIn(await bodyOf(request));
    const named = namedIn(text) ?? (asked === "POST /api/v1/bops" ? prototype.answer : null);
    const words = wordsIn(text);
    const fits = ({ answer }: NamedAnswer) => answer.request === asked && (answer.country === undefined || answer.country === country);
    const matching = answers.filter(fits);
    const ownAddress = request.method === "GET" && !answers.some(({ answer }) => answer.request === asked) ? namedOnly.find(fits) : undefined;
    // Words reach saved answers alone: a hand-written one is given only to a paste that names it.
    const found = (
      [...matching, ...namedOnly.filter(fits)].find(({ name }) => name === named) ??
      matching.find(({ name }) => words !== null && name.endsWith(`/${words}`)) ??
      matching[0] ??
      ownAddress
    )?.answer;
    if (found?.dropsConnection) {
      log(`dropped ${asked}`);
      request.socket.destroy();
      return;
    }
    const status = found?.status ?? 404;
    const body = found ? found.body : { standIn: `No saved answer for ${asked} in ${country}` };
    log(`${status} ${asked}`);
    const hold = found?.holdSeconds ?? (request.url?.startsWith("/api/v1/bops") ? prototype.hold : 0);
    if (hold > 0) await new Promise((resolve) => setTimeout(resolve, hold * 1000));
    // The boppin app may have given up and closed the request meanwhile.
    if (response.destroyed) return;
    response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
    response.end(JSON.stringify(body));
  };
  // A request the boppin app breaks off while its body is read, as a call it cancels can be, fails that
  // request alone: uncaught, it would end the server under every UI test still to run.
  const answerOrFail = (request: IncomingMessage, response: ServerResponse) => {
    answer(request, response).catch((error: unknown) => {
      log(`failed ${request.method} ${request.url}: ${error instanceof Error ? error.message : String(error)}`);
      response.destroy();
    });
  };
  const server = createServer(answerOrFail);
  await listen(server, options.port ?? 0, "127.0.0.1");
  const { port } = server.address() as AddressInfo;
  // The boppin app asks for localhost, whose IPv6 address it tries first: answered there too, no request starts with a
  // refused connection. A machine without IPv6 has only the IPv4 one.
  const servers = [server];
  const ipv6 = createServer(answerOrFail);
  if (await listen(ipv6, port, "::1").then(() => true, () => false)) servers.push(ipv6);
  return {
    url: `http://127.0.0.1:${port}`,
    close: async () => {
      await Promise.all(servers.map((each) => new Promise<void>((resolve, reject) => each.close((error) => (error ? reject(error) : resolve())))));
    },
  };
}

function listen(server: Server, port: number, host: string): Promise<void> {
  return new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, () => {
      server.off("error", reject);
      resolve();
    });
  });
}

/** `folder` is `libs/<library>/answers/saved` or `libs/<library>/answers/by-hand`. */
async function answersIn(folder: string): Promise<NamedAnswer[]> {
  const library = basename(resolve(folder, "../.."));
  const files = (await readdir(folder, { recursive: true })).filter((file) => file.endsWith(".json")).sort();
  return Promise.all(
    files.map(async (file) => ({
      name: `${library}/${file.slice(0, -".json".length).split(sep).join("/")}`,
      answer: JSON.parse(await readFile(join(folder, file), "utf8")) as SavedAnswer,
    })),
  );
}

async function bodyOf(request: AsyncIterable<Buffer>): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

function textIn(body: string): string | null {
  try {
    const { text } = JSON.parse(body) as { text?: unknown };
    return typeof text === "string" ? text : null;
  } catch {
    return null;
  }
}

/**
 * The answer `https://stand-in.test/<name>` names, or null. Without `https://` it names one too: the boppin app
 * sends that as words, for Suggestions.
 */
function namedIn(text: string | null): string | null {
  if (text === null) return null;
  const trimmed = text.trim();
  try {
    const link = new URL(trimmed.startsWith(`${NAMING_HOST}/`) ? `https://${trimmed}` : trimmed);
    return link.hostname === NAMING_HOST ? link.pathname.slice(1) : null;
  } catch {
    return null;
  }
}

/**
 * Words as the name of the answer for them, lowercase and joined by `-`: `vangelis blade` names
 * `…/suggestions/vangelis-blade`. A UI test types them, so its picture shows what a person would type, not a
 * stand-in.test name.
 */
function wordsIn(text: string | null): string | null {
  if (text === null) return null;
  const words = text.trim().toLowerCase().split(/\s+/).filter((word) => word !== "");
  return words.length === 0 || words.some((word) => /[/:]/.test(word)) ? null : words.join("-");
}
