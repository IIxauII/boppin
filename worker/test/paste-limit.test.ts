import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { pageOf, says, the } from "@boppin/website/test/page";
import { bopsRequest, ORIGIN, textBody } from "./app-bops-setup";
import { resetBops } from "./bops";
import { HEALTHY, recordedFetcher, testRouter } from "./helpers";
import { linesDrained } from "./lines";
import { expectSavedAnswer } from "./saved-answers";
import { DEEZER_LINK, SPOTIFY_LINK } from "./song-links";

beforeEach(resetBops);

function setup() {
  const fake = recordedFetcher(HEALTHY);
  const router = testRouter(fake.fetch);
  const send = async (request: Request): Promise<Response> => {
    const ctx = createExecutionContext();
    const response = await router.fetch(request, env, ctx);
    await waitOnExecutionContext(ctx);
    return response;
  };
  return {
    calls: fake.calls,
    fromBoppinApp: (link: string, visitor: string) =>
      send(bopsRequest(textBody(link), { "CF-Connecting-IP": visitor })),
    fromBrowser: (link: string, visitor: string, path = "/api/v1/paste", accept = "application/json") =>
      send(
        new Request(`${ORIGIN}${path}`, {
          method: "POST",
          headers: {
            Accept: accept,
            "Content-Type": "application/x-www-form-urlencoded",
            "CF-Connecting-IP": visitor,
          },
          body: new URLSearchParams({ url: link }).toString(),
        }),
      ),
  };
}

describe("the Visitor limit on pastes", () => {
  it("refuses a visitor's 31st paste in a minute, counting boppin.de's and the boppin apps' together, asking no music app", async () => {
    const { fromBoppinApp, fromBrowser, calls } = setup();
    const visitor = crypto.randomUUID();
    for (let i = 0; i < 10; i++) {
      expect((await fromBoppinApp(SPOTIFY_LINK, visitor)).status).toBe(200);
      expect((await fromBrowser(SPOTIFY_LINK, visitor)).status).toBe(200);
      expect((await fromBrowser(SPOTIFY_LINK, visitor, "/api/paste")).status).toBe(200);
    }
    await linesDrained();
    await resetBops();
    const asked = calls.length;

    const response = await fromBoppinApp(DEEZER_LINK, visitor);

    expect(response.status).toBe(429);
    expect(await response.clone().json()).toEqual({
      refusal: { code: "pasteLimit", values: {}, canRetry: true, pasteInstead: null },
    });
    expect((await fromBrowser(DEEZER_LINK, visitor)).status).toBe(429);
    expect((await fromBrowser(DEEZER_LINK, visitor, "/api/paste")).status).toBe(429);
    expect(calls).toHaveLength(asked);
    expect((await fromBoppinApp(SPOTIFY_LINK, crypto.randomUUID())).status).toBe(200);
    await expectSavedAnswer("../libs/paste/answers/saved/v1/bops/paste-limit.json", {
      request: "POST /api/v1/bops",
      response,
    });
  });

  it("tells boppin.de's reader to try again in a minute, and keeps the paste in the box of a page without its script", async () => {
    const { fromBrowser } = setup();
    const visitor = crypto.randomUUID();
    for (let i = 0; i < 30; i++) await fromBrowser("not a link", visitor);

    const script = await fromBrowser(SPOTIFY_LINK, visitor);
    expect(await script.json()).toEqual({ error: "Hold your horses. Try again in a minute.", canRetry: true });

    const form = await fromBrowser(SPOTIFY_LINK, visitor, "/api/v1/paste", "text/html");
    expect(form.status).toBe(429);
    const page = await pageOf(form);
    expect(says(page, '[role="alert"]')).toBe("Hold your horses. Try again in a minute.");
    expect(the(page, "input#url").getAttribute("value")).toBe(SPOTIFY_LINK);
  });
});
