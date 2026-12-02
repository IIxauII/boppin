import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { type StandIn, startStandIn } from "../stand-in/stand-in.ts";

const SAVED = [fileURLToPath(new URL("../../libs/catalog/answers/saved", import.meta.url))];
const saved = (path: string) => JSON.parse(readFileSync(new URL(`../../libs/catalog/answers/saved/${path}`, import.meta.url), "utf8"));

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

  it("answers 404 naming a request it has no saved answer for, so a test's failure says what was asked", async () => {
    standIn = await startStandIn({ answers: SAVED });
    const response = await fetch(`${standIn.url}/api/v1/nothing`, { method: "POST" });
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ standIn: "No saved answer for POST /api/v1/nothing in DE" });
  });
});
