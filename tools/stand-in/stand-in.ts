import { readdir, readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { basename, join, resolve, sep } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { field } from "../json.ts";

type SavedAnswer = Answered | DropsConnection;

interface Answered {
  readonly request: string;
  readonly country?: string;
  readonly status: number;
  readonly holdSeconds?: number;
  readonly body: unknown;
  readonly dropsConnection?: undefined;
}

interface DropsConnection {
  readonly request: string;
  readonly country?: string;
  readonly dropsConnection: true;
}

interface NamedAnswer {
  readonly name: string;
  readonly answer: SavedAnswer;
}

const NAMING_HOST = "stand-in.test";

/** In a music app's place, for the Safari extension: its Debug build runs here, and `?to=` holds the song's link. */
const SONG_PAGE = "/song-page";
const SONG_PAGE_MARKUP = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>A music app's song</title>
<style>
body { min-height: 200vh; margin: 0; padding: 20vh 0; background: #1db954; text-align: center; font: 28px system-ui; }
button { padding: 20px 40px; font: inherit; }
</style>
<button onclick="this.textContent = 'Playing'">Play</button>
<p></p>
<script>
let covered = Infinity, painted = Infinity;
const tell = () => {
  if (document.querySelector("[popover]")) covered = Math.min(covered, performance.now());
  if (covered === Infinity || painted === Infinity) return;
  const order = covered <= painted ? "before" : "after";
  document.querySelector("p").textContent = \`Covered \${order} the first paint, at \${covered | 0} and \${painted | 0} ms\`;
};
tell();
new MutationObserver(tell).observe(document.documentElement, { childList: true });
new PerformanceObserver((list) => {
  painted = list.getEntriesByName("first-contentful-paint")[0]?.startTime ?? painted;
  tell();
}).observe({ type: "paint", buffered: true });
</script>
</html>
`;

export interface StandInOptions {
  readonly answers: readonly string[];
  /** Some hand-written answers hold no country, so among `answers` they would answer for every country. */
  readonly namedOnly?: readonly string[];
  readonly country?: string | undefined;
  readonly port?: number;
  readonly log?: (line: string) => void;
}

export interface StandIn {
  readonly url: string;
  readonly close: () => Promise<void>;
}

export async function startStandIn(options: StandInOptions): Promise<StandIn> {
  const shelf: Shelf = {
    saved: (await Promise.all(options.answers.map((folder) => answersIn(folder)))).flat(),
    namedOnly: (await Promise.all((options.namedOnly ?? []).map((folder) => answersIn(folder)))).flat(),
    country: options.country ?? "DE",
  };
  const log = (line: string) => options.log?.(`${new Date().toISOString().slice(11, 23)} ${line}`);
  // Uncaught, a request the boppin app breaks off while its body is read would end the server for every later UI test.
  const answerOrFail = (request: IncomingMessage, response: ServerResponse) => {
    respond(shelf, log, request, response).catch((error: unknown) => {
      log(`failed ${request.method} ${request.url}: ${error instanceof Error ? error.message : String(error)}`);
      response.destroy();
    });
  };
  const server = createServer(answerOrFail);
  await listen(server, options.port ?? 0, "127.0.0.1");
  const address = server.address();
  if (address === null || typeof address === "string") throw new Error("the stand-in listens on no port");
  const { port } = address;
  // The boppin app tries localhost's IPv6 address first, and a machine without IPv6 has only the IPv4 one.
  const servers = [server];
  const ipv6 = createServer(answerOrFail);
  if (
    await listen(ipv6, port, "::1").then(
      () => true,
      () => false,
    )
  )
    servers.push(ipv6);
  return {
    url: `http://127.0.0.1:${port}`,
    close: async () => {
      await Promise.all(servers.map((each) => closed(each)));
    },
  };
}

interface Shelf {
  readonly saved: readonly NamedAnswer[];
  readonly namedOnly: readonly NamedAnswer[];
  readonly country: string;
}

function answerTo({ saved, namedOnly, country }: Shelf, asked: string, text: string | null): SavedAnswer | undefined {
  const fits = (each: NamedAnswer) =>
    each.answer.request === asked && (each.answer.country === undefined || each.answer.country === country);
  const named = namedIn(text);
  const words = wordsIn(text);
  const matching = saved.filter((each) => fits(each));
  // A GET has no body to name an answer in.
  const ownAddress =
    asked.startsWith("GET ") && !saved.some((each) => each.answer.request === asked)
      ? namedOnly.find((each) => fits(each))
      : undefined;
  return (
    [...matching, ...namedOnly.filter((each) => fits(each))].find(({ name }) => name === named) ??
    matching.find(({ name }) => words !== null && name.endsWith(`/${words}`)) ??
    matching[0] ??
    ownAddress
  )?.answer;
}

async function respond(
  shelf: Shelf,
  log: (line: string) => void,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  const asked = `${request.method} ${request.url}`;
  if (asked.startsWith(`GET ${SONG_PAGE}?`)) {
    log(`200 ${asked}`);
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    response.end(SONG_PAGE_MARKUP);
    return;
  }
  const found = answerTo(shelf, asked, textIn(await bodyOf(request)));
  if (found?.dropsConnection) {
    log(`dropped ${asked}`);
    request.socket.destroy();
    return;
  }
  const status = found?.status ?? 404;
  const body = found ? found.body : { standIn: `No saved answer for ${asked} in ${shelf.country}` };
  log(`${status} ${asked}`);
  const hold = found?.holdSeconds ?? 0;
  if (hold > 0) await sleep(hold * 1000);
  if (response.destroyed) return;
  response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  response.end(JSON.stringify(body));
}

function listen(server: Server, port: number, host: string): Promise<void> {
  return new Promise((listening, failed) => {
    server.once("error", failed);
    server.listen(port, host, () => {
      server.off("error", failed);
      listening();
    });
  });
}

function closed(server: Server): Promise<void> {
  return new Promise((done, failed) => {
    server.close((error?: Readonly<Error>) => {
      if (error) failed(error);
      else done();
    });
  });
}

const isSavedAnswer = (value: unknown): value is SavedAnswer => {
  const country = field(value, "country");
  const holdSeconds = field(value, "holdSeconds");
  return (
    typeof field(value, "request") === "string" &&
    (country === undefined || typeof country === "string") &&
    (holdSeconds === undefined || typeof holdSeconds === "number") &&
    (field(value, "dropsConnection") === true || typeof field(value, "status") === "number")
  );
};

async function answersIn(folder: string): Promise<NamedAnswer[]> {
  const library = basename(resolve(folder, "../.."));
  const files = (await readdir(folder, { recursive: true })).filter((file) => file.endsWith(".json")).toSorted();
  const named = await Promise.all(
    files.map(async (file): Promise<NamedAnswer[]> => {
      const answer: unknown = JSON.parse(await readFile(join(folder, file), "utf8"));
      // One message of a socket, which answers no request.
      if (field(answer, "message") !== undefined) return [];
      if (!isSavedAnswer(answer)) throw new Error(`${join(folder, file)} holds no answer`);
      return [{ name: `${library}/${file.slice(0, -".json".length).split(sep).join("/")}`, answer }];
    }),
  );
  return named.flat();
}

async function bodyOf(request: Readonly<AsyncIterable<Buffer>>): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
}

function textIn(body: string): string | null {
  try {
    const text = field(JSON.parse(body), "text");
    return typeof text === "string" ? text : null;
  } catch {
    return null;
  }
}

function namedIn(text: string | null): string | null {
  if (text === null) return null;
  const trimmed = text.trim();
  try {
    // Only without `https://` does the boppin app send the name as words, for Suggestions.
    const link = new URL(trimmed.startsWith(`${NAMING_HOST}/`) ? `https://${trimmed}` : trimmed);
    return link.hostname === NAMING_HOST ? link.pathname.slice(1) : null;
  } catch {
    return null;
  }
}

function wordsIn(text: string | null): string | null {
  if (text === null) return null;
  const words = text
    .trim()
    .toLowerCase()
    .split(/\s+/u)
    .filter((word) => word !== "");
  return words.length === 0 || words.some((word) => /[/:]/u.test(word)) ? null : words.join("-");
}
