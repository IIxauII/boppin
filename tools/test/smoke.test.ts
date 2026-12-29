import { describe, expect, it } from "vitest";
import { curlAnswer, smokeChecks, type Answer, type Expected } from "../smoke.ts";

const expected: Expected = { musicApps: ["spotify", "apple", "deezer"], claimFile: '{ "applinks": {} }\n' };

const LANDING = '<form class="convert" novalidate><input id="url" type="text"></form>';
const musicApps = (...ids: readonly string[]) =>
  JSON.stringify({ shown: 2, musicApps: ids.map((id) => ({ id, name: id })) });

const live: Record<string, Answer> = {
  "/": { status: 200, contentType: "text/html; charset=utf-8", body: LANDING, challenged: false },
  "/api/v1/music-apps": {
    status: 200,
    contentType: "application/json",
    body: musicApps("deezer", "spotify", "apple"),
    challenged: false,
  },
  "/.well-known/apple-app-site-association": {
    status: 200,
    contentType: "application/json",
    body: expected.claimFile,
    challenged: false,
  },
};

async function checked(changed: Readonly<Record<string, Partial<Answer> | Readonly<Error>>> = {}) {
  const checks = await smokeChecks((path) => {
    const change = changed[path];
    return change instanceof Error ? Promise.reject(change) : Promise.resolve({ ...live[path]!, ...change });
  }, expected);
  return Object.fromEntries(checks.map((check) => [check.name, check]));
}

describe("the smoke check", () => {
  it("passes a site that answers as the checkout says, whatever the music apps' order", async () => {
    const checks = await checked();
    expect(Object.values(checks).map((check) => check.passed)).toEqual([true, true, true]);
    expect(checks["music apps"]!.detail).toBe("GET /api/v1/music-apps -> 200, naming the Catalog's 3 music apps");
  });

  it("fails an answer that is not 200, and only that check", async () => {
    const checks = await checked({ "/": { status: 403, body: "Just a moment..." } });
    expect(checks["landing page"]).toMatchObject({ passed: false, detail: "GET / -> 403, not 200" });
    expect(checks["music apps"]!.passed).toBe(true);
    expect(checks["static file"]!.passed).toBe(true);
  });

  it("says so when the bot challenge answered in the site's place", async () => {
    const checks = await checked({ "/": { status: 403, body: "Just a moment...", challenged: true } });
    expect(checks["landing page"]).toMatchObject({
      passed: false,
      detail: "GET / -> 403, from the bot challenge, not the site: nothing was checked",
    });
  });

  it("fails a site that gives no answer, and says why", async () => {
    const checks = await checked({ "/api/v1/music-apps": new Error("The operation was aborted due to timeout") });
    expect(checks["music apps"]).toMatchObject({
      passed: false,
      detail: "GET /api/v1/music-apps got no answer: The operation was aborted due to timeout",
    });
  });
});

describe("the smoke check of the landing page", () => {
  it.each([
    ["no form", "<h1>boppin</h1>"],
    ["another form", LANDING.replace("convert", "search")],
    ["a form without the paste box", LANDING.replace('id="url"', 'id="q"')],
  ])("fails a landing page with %s", async (_, body) => {
    expect((await checked({ "/": { body } }))["landing page"]).toMatchObject({
      passed: false,
      detail: "GET / -> 200, without the paste form",
    });
  });
});

describe("the smoke check of the music apps", () => {
  it("fails music apps that are not the Catalog's, and names them", async () => {
    const checks = await checked({ "/api/v1/music-apps": { body: musicApps("spotify", "apple", "napster") } });
    expect(checks["music apps"]).toMatchObject({
      passed: false,
      detail:
        "GET /api/v1/music-apps -> 200, against this checkout's Catalog: missing deezer; not in the Catalog napster",
    });
  });

  it("fails duplicate music-app IDs and names them", async () => {
    const checks = await checked({
      "/api/v1/music-apps": { body: musicApps("spotify", "apple", "deezer", "spotify") },
    });
    expect(checks["music apps"]).toMatchObject({
      passed: false,
      detail: "GET /api/v1/music-apps -> 200, against this checkout's Catalog: twice spotify",
    });
  });

  it.each([
    ["not JSON", "<html>", "not JSON"],
    ["JSON without the list", "{}", "with no musicApps list"],
  ])("fails a music apps answer that is %s", async (_, body, detail) => {
    expect((await checked({ "/api/v1/music-apps": { body } }))["music apps"]).toMatchObject({
      passed: false,
      detail: `GET /api/v1/music-apps -> 200, ${detail}`,
    });
  });
});

describe("the smoke check of a static file", () => {
  it("fails a static file served without its _headers line", async () => {
    const checks = await checked({ "/.well-known/apple-app-site-association": { contentType: null } });
    expect(checks["static file"]!.passed).toBe(false);
    expect(checks["static file"]!.detail).toContain("Content-Type null");
  });

  it("fails a static file that is not the checkout's", async () => {
    const checks = await checked({ "/.well-known/apple-app-site-association": { body: "{}" } });
    expect(checks["static file"]).toMatchObject({
      passed: false,
      detail: "GET /.well-known/apple-app-site-association -> 200, not this checkout's file",
    });
  });
});

describe("curl's output", () => {
  it("is read back as the answer, the body's last line break kept", () => {
    expect(curlAnswer('{ "applinks": {} }\n\n200\napplication/json\n')).toEqual({
      status: 200,
      contentType: "application/json",
      body: '{ "applinks": {} }\n',
      challenged: false,
    });
  });

  it("knows the bot challenge by its header, and an answer with no Content-Type", () => {
    expect(curlAnswer("Just a moment...\n403\ntext/html; charset=UTF-8\nchallenge")).toMatchObject({
      status: 403,
      body: "Just a moment...",
      challenged: true,
    });
    expect(curlAnswer("\n204\n\n")).toEqual({ status: 204, contentType: null, body: "", challenged: false });
  });
});
