import { createExecutionContext, env, waitOnExecutionContext } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { HEALTHY, recordedFetcher, testRouter } from "./helpers";
import { expectSavedAnswer } from "./saved-answers";

const ORIGIN = "https://boppin.test";

async function request(path: string, init: RequestInit & { country?: string } = {}): Promise<Response> {
  const router = testRouter(recordedFetcher(HEALTHY).fetch);
  const ctx = createExecutionContext();
  const response = await router.fetch(new Request(`${ORIGIN}${path}`, { ...init, cf: { country: init.country } }), env, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}

const ids = (answer: { musicApps: { id: string }[] }) => answer.musicApps.map((musicApp) => musicApp.id);

describe("GET /api/v1/music-apps", () => {
  it("answers the music apps in the bop page's order for Germany, five before More apps", async () => {
    const response = await request("/api/v1/music-apps", { country: "DE" });
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toMatch(/^application\/json/);
    const answer = await response.clone().json<{ shown: number; musicApps: { id: string; name: string }[] }>();
    expect(answer.shown).toBe(5);
    expect(ids(answer)).toEqual(["spotify", "youtube", "amazon", "apple", "deezer", "tidal", "soundcloud", "qobuz", "audiomack", "bandcamp", "qqmusic"]);
    expect(answer.musicApps[0]).toEqual({ id: "spotify", name: "Spotify" });
    await expectSavedAnswer("libs/catalog/answers/saved/v1/music-apps/DE.json", { request: "GET /api/v1/music-apps", country: "DE", response });
  });

  it("answers France's order, Deezer second", async () => {
    const response = await request("/api/v1/music-apps", { country: "FR" });
    const answer = await response.clone().json<{ shown: number; musicApps: { id: string }[] }>();
    expect(ids(answer)).toEqual(["spotify", "deezer", "youtube", "apple", "amazon", "qobuz", "tidal", "soundcloud", "audiomack", "bandcamp", "qqmusic"]);
    await expectSavedAnswer("libs/catalog/answers/saved/v1/music-apps/FR.json", { request: "GET /api/v1/music-apps", country: "FR", response });
  });

  it("takes only GET and HEAD", async () => {
    const response = await request("/api/v1/music-apps", { method: "POST" });
    expect(response.status).toBe(405);
    expect(response.headers.get("Allow")).toBe("GET, HEAD");
  });
});
