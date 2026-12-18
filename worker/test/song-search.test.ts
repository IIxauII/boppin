import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it } from "vitest";
import { looksEnded, resetBops } from "./bops";
import { HEALTHY, recordedFetcher, testRouter } from "./helpers";

const ORIGIN = "https://boppin.test";
const NEEDS_SCRIPT =
  "Song search needs JavaScript. Paste a Spotify, Apple Music, Deezer, Audiomack, QQ Music or Bandcamp song link.";

function setup() {
  const fake = recordedFetcher(HEALTHY);
  const logged: Array<Record<string, unknown>> = [];
  const router = testRouter(fake.fetch, { log: (entry) => void logged.push(entry) });
  const contexts: ExecutionContext[] = [];
  /** The paste box's form post, as a browser without JavaScript sends it. */
  const submit = (text: string) => {
    const ctx = createExecutionContext();
    contexts.push(ctx);
    const body = new URLSearchParams({ url: text }).toString();
    return router.fetch(
      new Request(`${ORIGIN}/api/paste`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body,
      }),
      env,
      ctx,
    );
  };
  const settled = () => Promise.all(contexts.map((ctx) => waitOnExecutionContext(ctx)));
  return { submit, settled, calls: fake.calls, logged };
}

function boxValue(page: string): string | null {
  return /<input id="url"[^>]*value="([^"]*)"/u.exec(page)?.[1] ?? null;
}

beforeEach(async () => {
  await resetBops();
});

describe("words posted to the paste box's form", () => {
  it.each(["blinding lights", "will.i.am", "example.com/song", "  Bohemian Rhapsody Queen  "])(
    "refuse %j: a song search needs the page's script, and the words stay in the box",
    async (words) => {
      const { submit, calls } = setup();

      const response = await submit(words);

      expect(response.status).toBe(400);
      const page = await response.text();
      expect(page).toContain(`<p class="error" id="error" role="alert">${NEEDS_SCRIPT}</p>`);
      expect(boxValue(page)).toBe(words);
      expect(page).not.toContain('class="songs"');
      expect(calls).toEqual([]);
    },
  );

  it("log nothing of the words", async () => {
    const { submit, logged } = setup();

    await submit("blinding lights");

    expect(JSON.stringify(logged)).not.toMatch(/blinding/iu);
  });

  it("are refused as words only: a posted link still makes its bop", async () => {
    const { submit, settled } = setup();

    const response = await submit("https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC");

    expect(response.status).toBe(303);
    await settled();
    await looksEnded();
  });
});
