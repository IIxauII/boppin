import { readdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { basename, join, resolve, sep } from "node:path";

/** A saved answer as the Worker's tests write it: `libs/<subject>/answers/saved/v<N>/…` (root CLAUDE.md). */
interface SavedAnswer {
  request: string;
  country?: string;
  status: number;
  body: unknown;
}

/** A saved answer and its name, `<library>/<path in saved/ without .json>`, such as `paste/v1/bops/not-a-song`. */
interface NamedAnswer {
  name: string;
  answer: SavedAnswer;
}

/** The host of a pasted link that names a saved answer, for a request several answers share. */
const NAMING_HOST = "stand-in.test";

export interface StandInOptions {
  /** Folders whose `.json` files, at any depth, are saved answers. */
  answers: string[];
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
 * Serves the saved answers on 127.0.0.1 in the Worker's place, matched by method, path and country.
 * A request several answers share, such as every paste's `POST /api/v1/bops`, gets the first of them in
 * folder and path order, unless its body's `text` is a link to `https://stand-in.test/<name>`: a UI test
 * pastes one to reach a refusal or a bop, or types `stand-in.test/<name>` to reach Suggestions.
 */
export async function startStandIn(options: StandInOptions): Promise<StandIn> {
  const country = options.country ?? "DE";
  const answers = (await Promise.all(options.answers.map(answersIn))).flat();
  const server = createServer(async (request, response) => {
    const asked = `${request.method} ${request.url}`;
    const named = namedIn(await bodyOf(request));
    const matching = answers.filter(({ answer }) => answer.request === asked && (answer.country === undefined || answer.country === country));
    const found = (matching.find(({ name }) => name === named) ?? matching[0])?.answer;
    const status = found?.status ?? 404;
    const body = found ? found.body : { standIn: `No saved answer for ${asked} in ${country}` };
    options.log?.(`${status} ${asked}`);
    response.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
    response.end(JSON.stringify(body));
  });
  await new Promise<void>((resolve) => server.listen(options.port ?? 0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}`,
    close: () => new Promise((resolve, reject) => server.close((error) => (error ? reject(error) : resolve()))),
  };
}

/** `folder` is `libs/<library>/answers/saved`. */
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

/**
 * The answer a body `{ "text": "https://stand-in.test/<name>" }` names, or null. Without `https://` it names
 * one too: the boppin app sends that as words, for Suggestions.
 */
function namedIn(body: string): string | null {
  try {
    const { text } = JSON.parse(body) as { text?: unknown };
    if (typeof text !== "string") return null;
    const trimmed = text.trim();
    const link = new URL(trimmed.startsWith(`${NAMING_HOST}/`) ? `https://${trimmed}` : trimmed);
    return link.hostname === NAMING_HOST ? link.pathname.slice(1) : null;
  } catch {
    return null;
  }
}
