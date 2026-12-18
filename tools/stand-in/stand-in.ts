import { readdir, readFile } from "node:fs/promises";
import { createServer, type IncomingMessage, type Server, type ServerResponse } from "node:http";
import { basename, join, resolve, sep } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { field } from "../json.ts";

/** A saved or hand-written answer: `libs/<subject>/answers/<saved or by-hand>/v<N>/…` (root CLAUDE.md, "Saved answers"). */
type SavedAnswer = Answered | DropsConnection;

interface Answered {
  readonly request: string;
  readonly country?: string;
  readonly status: number;
  /** Hand-written only: how long the stand-in holds the answer, so a UI test sees the boppin app wait for it. */
  readonly holdSeconds?: number;
  readonly body: unknown;
  readonly dropsConnection?: undefined;
}

/** Hand-written only: no answer, the connection closed, so a UI test sees the boppin app with no connection. */
interface DropsConnection {
  readonly request: string;
  readonly country?: string;
  readonly dropsConnection: true;
}

/** An answer and its name, `<library>/<path in saved/ or by-hand/ without .json>`, such as `paste/v1/bops/not-a-song`. */
interface NamedAnswer {
  readonly name: string;
  readonly answer: SavedAnswer;
}

/** The host of a pasted link that names an answer, for a request several answers share. */
const NAMING_HOST = "stand-in.test";

export interface StandInOptions {
  /** Folders whose `.json` files, at any depth, are answers. */
  readonly answers: readonly string[];
  /**
   * Folders of answers given only to a request that names one, never in place of a missing answer: the
   * hand-written ones, some of which hold no country and would otherwise answer for every country.
   */
  readonly namedOnly?: readonly string[];
  /** The country the Worker would read from the request, for answers that depend on it. */
  readonly country?: string | undefined;
  /** 0 picks a free port. */
  readonly port?: number;
  readonly log?: (line: string) => void;
}

export interface StandIn {
  readonly url: string;
  readonly close: () => Promise<void>;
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
  const shelf: Shelf = {
    saved: (await Promise.all(options.answers.map((folder) => answersIn(folder)))).flat(),
    namedOnly: (await Promise.all((options.namedOnly ?? []).map((folder) => answersIn(folder)))).flat(),
    country: options.country ?? "DE",
  };
  const log = (line: string) => options.log?.(`${new Date().toISOString().slice(11, 23)} ${line}`);
  // A request the boppin app breaks off while its body is read, as a call it cancels can be, fails that
  // request alone: uncaught, it would end the server under every UI test still to run.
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
  // The boppin app asks for localhost, whose IPv6 address it tries first: answered there too, no request starts with a
  // refused connection. A machine without IPv6 has only the IPv4 one.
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

/** What a stand-in answers from, and the country it answers as. */
interface Shelf {
  readonly saved: readonly NamedAnswer[];
  readonly namedOnly: readonly NamedAnswer[];
  readonly country: string;
}

/** The answer to `asked`, the method and address of a request whose body holds `text`, picked as `startStandIn` says. */
function answerTo({ saved, namedOnly, country }: Shelf, asked: string, text: string | null): SavedAnswer | undefined {
  const fits = (each: NamedAnswer) =>
    each.answer.request === asked && (each.answer.country === undefined || each.answer.country === country);
  const named = namedIn(text);
  const words = wordsIn(text);
  const matching = saved.filter((each) => fits(each));
  const ownAddress =
    asked.startsWith("GET ") && !saved.some((each) => each.answer.request === asked)
      ? namedOnly.find((each) => fits(each))
      : undefined;
  // Words reach saved answers alone: a hand-written one is given only to a paste that names it.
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
  // The boppin app may have given up and closed the request meanwhile.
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

/** `folder` is `libs/<library>/answers/saved` or `libs/<library>/answers/by-hand`. */
async function answersIn(folder: string): Promise<NamedAnswer[]> {
  const library = basename(resolve(folder, "../.."));
  const files = (await readdir(folder, { recursive: true })).filter((file) => file.endsWith(".json")).toSorted();
  const named = await Promise.all(
    files.map(async (file): Promise<NamedAnswer[]> => {
      const answer: unknown = JSON.parse(await readFile(join(folder, file), "utf8"));
      // One message of a socket, which answers no request.
      if (field(answer, "message") !== undefined) return [];
      if (!isSavedAnswer(answer))
        throw new Error(`${join(folder, file)} holds no answer (root CLAUDE.md, "Saved answers")`);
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
  const words = text
    .trim()
    .toLowerCase()
    .split(/\s+/u)
    .filter((word) => word !== "");
  return words.length === 0 || words.some((word) => /[/:]/u.test(word)) ? null : words.join("-");
}
