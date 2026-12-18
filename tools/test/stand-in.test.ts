import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { type StandIn, startStandIn } from "../stand-in/stand-in.ts";

const SAVED = [fileURLToPath(new URL("../../libs/catalog/answers/saved", import.meta.url))];
const saved = (path: string) =>
  JSON.parse(readFileSync(new URL(`../../libs/catalog/answers/saved/${path}`, import.meta.url), "utf8"));

let standIn: StandIn | undefined;
afterEach(async () => {
  await standIn?.close();
  standIn = undefined;
});

describe("the stand-in server the boppin apps' UI tests talk to", () => {
  it("answers a request with its saved answer, for Germany unless told otherwise", async () => {
    standIn = await startStandIn({ answers: SAVED });
    const response = await fetch(`${standIn.url}/api/v1/music-apps`);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toMatch(/^application\/json/);
    expect(await response.json()).toEqual(saved("v1/music-apps/DE.json").body);
  });

  it("answers as the Worker does for the country it is started for", async () => {
    standIn = await startStandIn({ answers: SAVED, country: "FR" });
    const response = await fetch(`${standIn.url}/api/v1/music-apps`);
    expect(await response.json()).toEqual(saved("v1/music-apps/FR.json").body);
  });

  it("logs each request with the time it came, to read beside the boppin app's own log", async () => {
    const lines: string[] = [];
    standIn = await startStandIn({ answers: SAVED, log: (line) => void lines.push(line) });
    await fetch(`${standIn.url}/api/v1/music-apps`);
    expect(lines).toEqual([expect.stringMatching(/^\d\d:\d\d:\d\d\.\d{3} 200 GET \/api\/v1\/music-apps$/)]);
  });

  it("answers 404 naming a request it has no saved answer for, so a test's failure says what was asked", async () => {
    standIn = await startStandIn({ answers: SAVED });
    const response = await fetch(`${standIn.url}/api/v1/nothing`, { method: "POST" });
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ standIn: "No saved answer for POST /api/v1/nothing in DE" });
  });
});

describe("the stand-in server's connections", () => {
  it("answers on localhost's IPv6 address too, which the boppin app tries first", async () => {
    standIn = await startStandIn({ answers: SAVED });
    const { port } = new URL(standIn.url);
    const response = await fetch(`http://[::1]:${port}/api/v1/music-apps`);
    expect(response.status).toBe(200);
  });

  it("goes on answering after a request is broken off before its body has all arrived, as a call the boppin app cancels can be", async () => {
    standIn = await startStandIn({ answers: SAVED });
    const { port } = new URL(standIn.url);
    await new Promise<void>((resolve, reject) => {
      const socket = connect(Number(port), "127.0.0.1", () => {
        socket.write('POST /api/v1/bops HTTP/1.1\r\nHost: stand-in\r\nContent-Length: 100\r\n\r\n{"text":', () => {
          socket.destroy();
        });
      });
      socket.on("close", () => {
        resolve();
      });
      socket.on("error", reject);
    });
    // Long enough for the stand-in to have met the broken request.
    await sleep(50);
    const response = await fetch(`${standIn.url}/api/v1/music-apps`);
    expect(response.status).toBe(200);
  });
});

describe("saved answers that share a request", () => {
  it("answers a request several saved answers share with the one a pasted stand-in.test link names, and the first by path otherwise", async () => {
    const libs = fileURLToPath(new URL("../../libs/", import.meta.url));
    standIn = await startStandIn({ answers: [`${libs}bop/answers/saved`, `${libs}paste/answers/saved`] });
    const paste = (text: string) =>
      fetch(`${standIn!.url}/api/v1/bops`, { method: "POST", body: JSON.stringify({ text }) });
    const answer = (lib: string, path: string) =>
      JSON.parse(readFileSync(new URL(`../../libs/${lib}/answers/saved/v1/bops/${path}`, import.meta.url), "utf8"));

    const refused = await paste("https://stand-in.test/paste/v1/bops/music-app-not-answering");
    expect(refused.status).toBe(502);
    expect(await refused.json()).toEqual(answer("paste", "music-app-not-answering.json").body);

    const made = await paste("https://stand-in.test/bop/v1/bops/new-song");
    expect(made.status).toBe(200);
    expect(await made.json()).toEqual(answer("bop", "new-song.json").body);

    const unnamed = await paste("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC");
    expect(await unnamed.json()).toEqual(answer("bop", "known-song.json").body);
  });
});

describe("words typed for Suggestions", () => {
  it("answers words typed for Suggestions with the answer a bare stand-in.test/<name> names, which the boppin app sends as words", async () => {
    const libs = fileURLToPath(new URL("../../libs/", import.meta.url));
    standIn = await startStandIn({ answers: [`${libs}paste/answers/saved`] });
    const suggest = (text: string) =>
      fetch(`${standIn!.url}/api/v1/suggestions`, { method: "POST", body: JSON.stringify({ text }) });
    const answer = (path: string) =>
      JSON.parse(
        readFileSync(new URL(`../../libs/paste/answers/saved/v1/suggestions/${path}`, import.meta.url), "utf8"),
      );

    expect(await (await suggest("stand-in.test/paste/v1/suggestions/words")).json()).toEqual(answer("words.json").body);
    expect(await (await suggest("  stand-in.test/paste/v1/suggestions/none-found  ")).json()).toEqual(
      answer("none-found.json").body,
    );
    expect(await (await suggest("blinding lights")).json()).toEqual(answer("isrc.json").body);
  });

  it("answers words with the answer named for them, so a UI test's Paste box shows the words a person types", async () => {
    const libs = fileURLToPath(new URL("../../libs/", import.meta.url));
    standIn = await startStandIn({ answers: [`${libs}bop/answers/saved`, `${libs}paste/answers/saved`] });
    const suggest = (text: string) =>
      fetch(`${standIn!.url}/api/v1/suggestions`, { method: "POST", body: JSON.stringify({ text }) });
    const answer = (path: string) =>
      JSON.parse(
        readFileSync(new URL(`../../libs/paste/answers/saved/v1/suggestions/${path}`, import.meta.url), "utf8"),
      );

    expect(await (await suggest("vangelis blade")).json()).toEqual(answer("vangelis-blade.json").body);
    expect(await (await suggest(" Vangelis  Blade ")).json()).toEqual(answer("vangelis-blade.json").body);
    expect(await (await suggest("vangelis bla")).json()).toEqual(answer("isrc.json").body);
  });
});

describe("a hand-written answer", () => {
  it("answers with a hand-written answer only when a pasted stand-in.test link names it, its byHand note left out as the Worker would", async () => {
    const libs = fileURLToPath(new URL("../../libs/", import.meta.url));
    standIn = await startStandIn({
      answers: [`${libs}bop/answers/saved`],
      namedOnly: [`${libs}bop/answers/by-hand`, `${libs}paste/answers/by-hand`],
    });
    const paste = (text: string) =>
      fetch(`${standIn!.url}/api/v1/bops`, { method: "POST", body: JSON.stringify({ text }) });
    const byHand = JSON.parse(
      readFileSync(new URL("../../libs/bop/answers/by-hand/v1/bops/unknown-music-app.json", import.meta.url), "utf8"),
    );

    const made = await paste("https://stand-in.test/bop/v1/bops/unknown-music-app");
    expect(made.status).toBe(200);
    expect(await made.json()).toEqual(byHand.body);

    for (const unnamed of [
      await paste("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC"),
      await paste("unknown music app"),
    ]) {
      const { bop } = (await unnamed.json()) as { bop: { musicApps: { id: string }[] } };
      expect(bop.musicApps.map((link) => link.id)).not.toContain("napster");
    }
  });

  it("never answers with a hand-written answer in place of a missing one, though some hold no country", async () => {
    const libs = fileURLToPath(new URL("../../libs/", import.meta.url));
    standIn = await startStandIn({ answers: [...SAVED], namedOnly: [`${libs}paste/answers/by-hand`], country: "JP" });
    const response = await fetch(`${standIn.url}/api/v1/music-apps`);
    expect(response.status).toBe(404);
  });
});

describe("a hand-written answer to a GET", () => {
  it("answers a GET, which has no body to name an answer, with the hand-written answer for its address when no saved answer has it", async () => {
    const folder = mkdtempSync(join(tmpdir(), "stand-in-"));
    try {
      const libs = fileURLToPath(new URL("../../libs/", import.meta.url));
      const libFolder = join(folder, "bop", "answers", "by-hand", "v1", "bops", "read");
      mkdirSync(libFolder, { recursive: true });
      writeFileSync(
        join(libFolder, "own.json"),
        JSON.stringify({ byHand: "own", request: "GET /api/v1/bops/OwnAddrs", status: 200, body: { own: true } }),
      );
      writeFileSync(
        join(libFolder, "known.json"),
        JSON.stringify({ byHand: "known", request: "GET /api/v1/bops/Ab3dE9xZ", status: 200, body: { byHand: true } }),
      );
      standIn = await startStandIn({
        answers: [`${libs}bop/answers/saved`],
        namedOnly: [join(folder, "bop", "answers", "by-hand")],
      });
      const saved = JSON.parse(
        readFileSync(new URL("../../libs/bop/answers/saved/v1/bops/read/known-bop.json", import.meta.url), "utf8"),
      );

      const own = await fetch(`${standIn.url}/api/v1/bops/OwnAddrs`);
      expect(own.status).toBe(200);
      expect(await own.json()).toEqual({ own: true });

      const known = await fetch(`${standIn.url}/api/v1/bops/Ab3dE9xZ`);
      expect(await known.json()).toEqual(saved.body);
    } finally {
      rmSync(folder, { recursive: true });
    }
  });
});

describe("a hand-written answer that comes late or never", () => {
  it("holds a hand-written answer for its holdSeconds, so a UI test sees a wait", async () => {
    const folder = mkdtempSync(join(tmpdir(), "stand-in-"));
    try {
      const libFolder = join(folder, "bop", "answers", "by-hand", "v1", "bops");
      mkdirSync(libFolder, { recursive: true });
      writeFileSync(
        join(libFolder, "slow.json"),
        JSON.stringify({
          byHand: "slow",
          request: "POST /api/v1/bops",
          status: 200,
          holdSeconds: 0.4,
          body: { held: true },
        }),
      );
      standIn = await startStandIn({ answers: [], namedOnly: [join(folder, "bop", "answers", "by-hand")] });
      const started = performance.now();
      const response = await fetch(`${standIn.url}/api/v1/bops`, {
        method: "POST",
        body: JSON.stringify({ text: "https://stand-in.test/bop/v1/bops/slow" }),
      });
      expect(await response.json()).toEqual({ held: true });
      expect(performance.now() - started).toBeGreaterThanOrEqual(400);
    } finally {
      rmSync(folder, { recursive: true });
    }
  });

  it("closes the connection without answering for a hand-written answer that drops it, as a lost connection does", async () => {
    const libs = fileURLToPath(new URL("../../libs/", import.meta.url));
    standIn = await startStandIn({ answers: [`${libs}bop/answers/saved`], namedOnly: [`${libs}bop/answers/by-hand`] });
    await expect(fetch(`${standIn.url}/api/v1/bops/NoAnswer`)).rejects.toThrow("fetch failed");
  });
});
