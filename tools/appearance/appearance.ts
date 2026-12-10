import { createServer, type RequestListener, type Server } from "node:http";
import type { AddressInfo } from "node:net";

export type Theme = "light" | "dark";

export interface AppearanceOptions {
  /** Turns the simulator: main.ts runs `simctl`. Rejects with why it couldn't. */
  set: (theme: Theme) => Promise<void>;
  /** 0 picks a free port. */
  port?: number;
  log?: (line: string) => void;
}

export interface Appearance {
  url: string;
  close(): Promise<void>;
}

/**
 * Lets a UI test turn its own simulator light or dark between two pictures of a screen: a test runs inside
 * the simulator and can't run `simctl`, and XCTest's own switch left the app light on iOS 27.2.
 * `GET /appearance/<light or dark>` answers 200 with the theme once `set` has turned the simulator, and 500 with
 * why when it couldn't. The test reads the body: its `Data(contentsOf:)` doesn't tell it the status.
 */
export async function startAppearance({ set, port = 0, log = () => {} }: AppearanceOptions): Promise<Appearance> {
  const answerRequest: RequestListener = (request, response) => {
    const theme = /^\/appearance\/(light|dark)$/.exec(request.url ?? "")?.[1] as Theme | undefined;
    const answer = (status: number, body: string) => {
      log(`${new Date().toISOString()} ${request.method} ${request.url} ${status}${status === 200 ? "" : ` ${body}`}`);
      response.writeHead(status, { "content-type": "text/plain; charset=utf-8" }).end(body);
    };
    if (request.method !== "GET" || theme === undefined) return answer(404, "GET /appearance/light or /appearance/dark");
    set(theme).then(
      () => answer(200, theme),
      (error: unknown) => answer(500, error instanceof Error ? error.message : String(error)),
    );
  };
  const server = createServer(answerRequest);
  await listen(server, port, "127.0.0.1");
  const taken = (server.address() as AddressInfo).port;
  // As the stand-in does: the test asks for localhost, whose IPv6 address it tries first.
  const servers = [server];
  const ipv6 = createServer(answerRequest);
  if (await listen(ipv6, taken, "::1").then(() => true, () => false)) servers.push(ipv6);
  return {
    url: `http://127.0.0.1:${taken}`,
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
