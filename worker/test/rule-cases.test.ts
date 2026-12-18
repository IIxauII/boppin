import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LONGEST_PASTE, REFUSAL_CODES, type RefusalCode } from "@boppin/paste";
import longestPaste from "@boppin/paste/cases/longest-paste.json";
import songSearchLetters from "@boppin/paste/cases/song-search-letters.json";
import theWait from "@boppin/paste/cases/the-wait.json";
import { TEXTS } from "@boppin/texts/worker";
import type { BopAnswer, RefusalAnswer } from "../src/app-endpoints";
import { resetBops } from "./bops";
import { forWorker, HEALTHY, held, keptContext, recordedFetcher, refusalOf, testRouter, type Routes } from "./helpers";

const ORIGIN = "https://boppin.test";
const SPOTIFY_TRACK = "https://open.spotify.com/track/";

type Case = { readonly builds: readonly string[] };

// The boppin link addresses are read in apple-claim.test.ts, the refusals' sentences in refusal-text.test.ts.
const READ = [
  "../../libs/bop/cases/boppin-link-addresses.json",
  "../../libs/paste/cases/longest-paste.json",
  "../../libs/paste/cases/refusal-sentences.json",
  "../../libs/paste/cases/song-search-letters.json",
  "../../libs/paste/cases/the-wait.json",
];

type Router = ReturnType<typeof testRouter>;

/** What a paste ended in, as either kind of answer says it. */
type Ended =
  | { readonly bop: true; readonly cache: string | null }
  | { readonly bop: false; readonly status: number; readonly code: string | undefined; readonly canRetry: boolean };

/** boppin.de's answer names no code, only the Refusal's sentence: its text, then what to paste instead. */
const codeSaidBy = (sentence = ""): RefusalCode | undefined =>
  REFUSAL_CODES.find((code) => {
    const text = TEXTS.en[code];
    return typeof text === "string" && sentence.startsWith(text);
  });

/** boppin.de's Paste box, as its script posts, and a boppin app's: each answers in its own kind. */
const PASTERS: readonly {
  readonly name: string;
  readonly refusesWords: RefusalCode;
  readonly post: (router: Router, text: string, ctx: ExecutionContext) => Promise<Response>;
  readonly ended: (response: Response) => Promise<Ended>;
}[] = [
  {
    name: "boppin.de's paste",
    refusesWords: "songSearchNeedsScript",
    post: (router, text, ctx) =>
      router.fetch(
        new Request(`${ORIGIN}/api/v1/paste`, {
          method: "POST",
          headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ url: text }).toString(),
        }),
        env,
        ctx,
      ),
    async ended(response) {
      const answer = await response.json<{ to?: string; error?: string; canRetry?: boolean }>();
      if (answer.to !== undefined) return { bop: true, cache: response.headers.get("X-Boppin-Cache") };
      return {
        bop: false,
        status: response.status,
        code: codeSaidBy(answer.error),
        canRetry: answer.canRetry === true,
      };
    },
  },
  {
    name: "a boppin app's bop",
    refusesWords: "notALink",
    post: (router, text, ctx) =>
      router.fetch(
        new Request(`${ORIGIN}/api/v1/bops`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
        }),
        env,
        ctx,
      ),
    async ended(response) {
      if (response.ok) {
        expect((await response.json<BopAnswer>()).bop.id).toMatch(/^[0-9A-Za-z]{8}$/u);
        return { bop: true, cache: response.headers.get("X-Boppin-Cache") };
      }
      const { refusal } = await response.json<RefusalAnswer>();
      return { bop: false, status: response.status, code: refusal.code, canRetry: refusal.canRetry };
    },
  },
];

/** A refusal as a paste ends in it; `canRetry` stands in for the refusal's own where a case says whether Try again can help. */
function refusedAs(code: string, canRetry?: boolean): Ended {
  const refusal = refusalOf(code);
  return { bop: false, status: refusal.status, code, canRetry: canRetry ?? refusal.tryAgain };
}

async function pasteOnce(paster: (typeof PASTERS)[number], text: string, routes: Routes = HEALTHY): Promise<Ended> {
  const router = testRouter(recordedFetcher(routes).fetch);
  const ctx = createExecutionContext();
  const ended = await paster.ended(await paster.post(router, text, ctx));
  await waitOnExecutionContext(ctx);
  return ended;
}

beforeEach(resetBops);

it("reads every rule case file with a case naming the Worker", () => {
  const files = import.meta.glob<{ readonly cases: readonly Case[] }>("../../libs/*/cases/*.json", {
    eager: true,
    import: "default",
  });
  const naming = Object.keys(files).filter(
    (path) => files[path]?.cases.some((one) => one.builds.includes("worker")) === true,
  );
  expect(naming.toSorted()).toEqual(READ);
});

describe("the wait (libs/paste/cases/the-wait.json)", () => {
  const cases = forWorker(theWait.cases);
  const gaveUp = cases.filter((one) => one.then.length === 0);
  const triedAgain = cases.filter((one) => one.then.map((step) => step.comes).join() === "Try again,the bop");

  it("has no case naming the Worker that it doesn't read", () => {
    expect(gaveUp.length + triedAgain.length).toBe(cases.length);
    expect(gaveUp.length).toBeGreaterThan(0);
    expect(triedAgain.length).toBeGreaterThan(0);
  });

  describe.each(PASTERS)("$name", (paster) => {
    it.each(gaveUp)(
      "refuses with the give-up's own refusal, $note, when a music app doesn't answer, saying Try again can help as the case does",
      async (one) => {
        const ended = await pasteOnce(paster, `${SPOTIFY_TRACK}4uLU6hMCjMI75M1A2tKUQC`, {
          ...HEALTHY,
          [SPOTIFY_TRACK]: { status: 500 },
        });
        expect(ended).toEqual(refusedAs(one.note!, one.tryAgain));
      },
    );

    it.each(triedAgain)(
      "keeps a paste running after its caller gave up, so Try again finds its bop at once ($is at $atS s)",
      async (one) => {
        const spotify = held(SPOTIFY_TRACK);
        const router = testRouter(spotify.fetch);
        const { ctx: gaveUpOn, kept } = keptContext();
        const text = `${SPOTIFY_TRACK}4uLU6hMCjMI75M1A2tKUQC`;

        // Never read, as by a caller that gave up.
        void paster.post(router, text, gaveUpOn);
        await vi.waitUntil(() => kept.length > 0);
        spotify.release();
        await Promise.all(kept);

        const again = createExecutionContext();
        const ended = await paster.ended(await paster.post(router, text, again));
        await waitOnExecutionContext(again);
        expect(one.is).toBe("landed");
        expect(ended).toEqual({ bop: true, cache: "HIT" });
      },
    );
  });
});

const padWith = (one: Pick<(typeof longestPaste.cases)[number], "text" | "paddedTo">, padding: string) =>
  one.paddedTo === null ? one.text : one.text.padEnd(one.paddedTo, padding);

describe("the longest paste (libs/paste/cases/longest-paste.json)", () => {
  // Three bytes of UTF-8, so nine once a form writes each as %XX: the most any code unit takes.
  const OUTSIDE_ASCII = "語";
  const cases = forWorker(longestPaste.cases).map(
    (one) =>
      ({
        ...one,
        length: one.paddedTo ?? one.text.length,
        padded: padWith(one, "x"),
        outsideAscii: padWith(one, OUTSIDE_ASCII),
      }) as const,
  );

  it("has a case of each end naming the Worker", () => {
    expect(cases.map((one) => one.then).toSorted()).toEqual(["pasteTooLong", "read"]);
  });

  describe.each(PASTERS)("$name", (paster) => {
    async function expectEnds(one: (typeof cases)[number], text: string): Promise<void> {
      const ended = await pasteOnce(paster, text);
      if (one.then === "read") {
        expect(ended).toEqual({ bop: true, cache: "MISS" });
        return;
      }
      expect(ended).toEqual(refusedAs(one.then));
    }

    it.each(cases)("answers a paste of $length code units with $then", (one) => expectEnds(one, one.padded));

    it.each(cases)("answers a paste of $length code units padded outside ASCII with $then", (one) =>
      expectEnds(one, one.outsideAscii),
    );

    const longer = cases.filter((one) => one.then !== "read");
    it.each(longer.flatMap((one) => [one, { ...one, length: one.length * 100 } as const]))(
      "answers a paste of $length code units, every one outside ASCII, with $then",
      (one) => expectEnds(one, OUTSIDE_ASCII.repeat(one.length)),
    );

    it("reads the longest paste with every code unit outside ASCII, as the words they are", async () => {
      expect(await pasteOnce(paster, OUTSIDE_ASCII.repeat(LONGEST_PASTE))).toEqual(refusedAs(paster.refusesWords));
    });
  });
});

describe("the song search's letters (libs/paste/cases/song-search-letters.json)", () => {
  const SEARCH = "https://api.deezer.com/search";
  const ASKERS: readonly { readonly name: string; readonly request: (text: string) => Request }[] = [
    {
      name: "a boppin app's Suggestions",
      request: (text) =>
        new Request(`${ORIGIN}/api/v1/suggestions`, {
          method: "POST",
          headers: { "Content-Type": "application/json", "CF-Connecting-IP": crypto.randomUUID() },
          body: JSON.stringify({ text }),
        }),
    },
    {
      name: "boppin.de's Suggestions",
      request: (text) =>
        new Request(`${ORIGIN}/api/v1/suggestion-rows`, {
          method: "POST",
          headers: { "Content-Type": "application/x-www-form-urlencoded", "CF-Connecting-IP": crypto.randomUUID() },
          body: new URLSearchParams({ q: text }).toString(),
        }),
    },
  ];

  describe.each(ASKERS)("$name", (asker) => {
    it.each(forWorker(songSearchLetters.cases))(
      "asks the song search for $asks when the box holds $text",
      async (one) => {
        const fake = recordedFetcher({ [SEARCH]: { body: '{"data":[],"total":0}' } });
        const router = testRouter(fake.fetch);
        const ctx = createExecutionContext();
        await router.fetch(asker.request(one.text), env, ctx);
        await waitOnExecutionContext(ctx);
        const asked = fake.calls
          .filter((url) => url.startsWith(SEARCH))
          .map((url) => new URL(url).searchParams.get("q"));
        expect(asked).toEqual([one.asks].filter((asks) => asks !== null));
      },
    );
  });
});
