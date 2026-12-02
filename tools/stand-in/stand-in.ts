import { readdir, readFile } from "node:fs/promises";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";

/** A saved answer as the Worker's tests write it: `libs/<subject>/answers/saved/v<N>/…` (root CLAUDE.md). */
interface SavedAnswer {
  request: string;
  country?: string;
  status: number;
  body: unknown;
}

export interface StandInOptions {
  /** Folders whose `.json` files, at any depth, are saved answers. */
  answers: string[];
  /** The country the Worker would read from the request, for answers that depend on it. */
  country?: string;
  /** 0 picks a free port. */
  port?: number;
  /** Called with a line per request answered. */
  log?: (line: string) => void;
}

export interface StandIn {
  url: string;
  close(): Promise<void>;
}

/** Serves the saved answers on 127.0.0.1 in the Worker's place, matched by method, path and country. */
export async function startStandIn(options: StandInOptions): Promise<StandIn> {
  const country = options.country ?? "DE";
  const answers = (await Promise.all(options.answers.map(answersIn))).flat();
  const server = createServer((request, response) => {
    const asked = `${request.method} ${request.url}`;
    const found = answers.find((answer) => answer.request === asked && (answer.country === undefined || answer.country === country));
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

async function answersIn(folder: string): Promise<SavedAnswer[]> {
  const files = (await readdir(folder, { recursive: true })).filter((file) => file.endsWith(".json"));
  return Promise.all(files.map(async (file) => JSON.parse(await readFile(join(folder, file), "utf8")) as SavedAnswer));
}
