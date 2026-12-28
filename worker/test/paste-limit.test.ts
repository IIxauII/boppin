import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { bopsRequest, textBody } from "./app-bops-setup";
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
    paste: (link: string, visitor: string) => send(bopsRequest(textBody(link), { "CF-Connecting-IP": visitor })),
  };
}

describe("the Visitor limit on pastes", () => {
  it("refuses a visitor's 31st paste in a minute, asking no music app", async () => {
    const { paste, calls } = setup();
    const visitor = crypto.randomUUID();
    for (let i = 0; i < 30; i++) expect((await paste(SPOTIFY_LINK, visitor)).status).toBe(200);
    await linesDrained();
    await resetBops();
    const asked = calls.length;

    const response = await paste(DEEZER_LINK, visitor);

    expect(response.status).toBe(429);
    expect(await response.clone().json()).toEqual({
      refusal: { code: "pasteLimit", values: {}, canRetry: true, pasteInstead: null },
    });
    expect(calls).toHaveLength(asked);
    expect((await paste(SPOTIFY_LINK, crypto.randomUUID())).status).toBe(200);
    await expectSavedAnswer("../libs/paste/answers/saved/v1/bops/paste-limit.json", {
      request: "POST /api/v1/bops",
      response,
    });
  });

  it("shares a rate-limit bucket across IPv6 addresses in the same /64, while keeping other /64 prefixes separate", async () => {
    const { paste } = setup();
    const [a = 0, b = 0] = [...crypto.getRandomValues(new Uint16Array(2))];
    const subnet = `2001:db8:${a.toString(16)}:${b.toString(16)}`;
    const otherSubnet = `2001:db8:${a.toString(16)}:${((b + 1) % 0x10000).toString(16)}`;
    for (let i = 0; i < 30; i++) expect((await paste(SPOTIFY_LINK, `${subnet}::${i + 1}`)).status).toBe(200);
    await linesDrained();

    expect((await paste(SPOTIFY_LINK, `${subnet}::ffff`)).status).toBe(429);
    expect((await paste(SPOTIFY_LINK, `${otherSubnet}::1`)).status).toBe(200);
    await linesDrained();
  });
});
