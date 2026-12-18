import { describe, expect, it } from "vitest";
import {
  ask,
  decodeEntities,
  isoDurationMs,
  metaContent,
  readAll,
  readSmall,
  readUntil,
  retryAfterSeconds,
  USER_AGENT,
  type Answer,
} from "../src/lib/http";
import type { Fetcher } from "../src/types";
import { trackedBody } from "./helpers";

const TARGET = "https://upstream.example/thing";
const JSON_READ = { label: "X", read: "json" } as const;
const HEAD_READ = { label: "X", read: { until: "</head>", maxBytes: 1024 } };

function answering(answer: () => Response | Promise<Response>): {
  fetch: Fetcher;
  requests: Array<{ readonly url: string; readonly init: RequestInit | undefined }>;
} {
  const requests: Array<{ readonly url: string; readonly init: RequestInit | undefined }> = [];
  return {
    requests,
    fetch: (url, init) => {
      requests.push({ url, init });
      return Promise.try(answer);
    },
  };
}

function rejecting(value: unknown): Fetcher {
  return () =>
    Promise.try(() => {
      throw value;
    });
}

const refusing = (text: string) => answering(() => new Response(text, { status: 403 })).fetch;

function errorOf(answer: { readonly kind: Answer<unknown>["kind"]; readonly error?: unknown }): unknown {
  if (answer.kind !== "failed") throw new Error(`answered as ${answer.kind}, not as failed`);
  return answer.error;
}

describe("ask: one request to a music app", () => {
  it("sends boppin's User-Agent and a timeout signal, and keeps the caller's headers", async () => {
    const fake = answering(() => new Response("{}"));
    await ask(fake.fetch, TARGET, { ...JSON_READ, headers: { "Accept-Language": "en" } });
    const init = fake.requests[0]?.init;
    const headers = new Headers(init?.headers);
    expect(headers.get("User-Agent")).toBe(USER_AGENT);
    expect(headers.get("Accept-Language")).toBe("en");
    expect(init?.signal).toBeInstanceOf(AbortSignal);
    expect(init?.signal?.aborted).toBe(false);

    await ask(fake.fetch, TARGET, { ...JSON_READ, headers: { "User-Agent": "someone-else" } });
    expect(new Headers(fake.requests[1]?.init?.headers).get("User-Agent")).toBe("someone-else");
  });

  it.each([
    ["200", () => new Response("{}")],
    ["404", () => new Response("", { status: 404 })],
    ["503", () => new Response("", { status: 503 })],
    [
      "rejected request",
      () => {
        throw new TypeError("network down");
      },
    ],
  ])("makes exactly one request, whatever the answer (%s)", async (_, answer) => {
    const fake = answering(answer);
    await ask(fake.fetch, TARGET, JSON_READ);
    expect(fake.requests.map((request) => request.url)).toEqual([TARGET]);
  });

  it("posts a JSON request body, with its content type", async () => {
    const fake = answering(() => new Response("{}"));
    await ask(fake.fetch, TARGET, { ...JSON_READ, json: { search_text: "Ärzte", fan_id: null } });
    const init = fake.requests[0]?.init;
    expect(init?.method).toBe("POST");
    expect(init?.body).toBe('{"search_text":"Ärzte","fan_id":null}');
    expect(new Headers(init?.headers).get("Content-Type")).toBe("application/json");
  });

  it("answers a JSON body as a value", async () => {
    const fake = answering(() => new Response('{"title":"A","n":[1,2]}'));
    expect(await ask(fake.fetch, TARGET, JSON_READ)).toEqual({ kind: "answered", body: { title: "A", n: [1, 2] } });
  });

  it("reads a page's head up to the marker and releases the rest", async () => {
    const body = trackedBody(["<head><title>x</title></head>", "<body>big</body>", "<footer/>"]);
    const answer = await ask(answering(() => new Response(body.stream)).fetch, TARGET, HEAD_READ);
    expect(answer).toEqual({ kind: "answered", body: "<head><title>x</title></head>" });
    expect(body.cancelled()).toBe(true);
    expect(body.pulls()).toBe(1);
  });

  it("reads a whole page as text within the cap", async () => {
    const answer = await ask(answering(() => new Response("<html>all of it</html>")).fetch, TARGET, {
      label: "X",
      read: { maxBytes: 1024 },
    });
    expect(answer).toEqual({ kind: "answered", body: "<html>all of it</html>" });
  });

  it("answers a whole page over the cap with no body, unread when it declares its length", async () => {
    const declared = trackedBody(["<html>"]);
    const unread = await ask(
      answering(() => new Response(declared.stream, { headers: { "Content-Length": "2048" } })).fetch,
      TARGET,
      {
        label: "X",
        read: { maxBytes: 1024 },
      },
    );
    expect(unread).toEqual({ kind: "answered", body: null });
    expect(declared.pulls()).toBe(0);
    expect(declared.cancelled()).toBe(true);

    const undeclared = await ask(answering(() => new Response("x".repeat(2048))).fetch, TARGET, {
      label: "X",
      read: { maxBytes: 1024 },
    });
    expect(undeclared).toEqual({ kind: "answered", body: null });
  });

  it("hands back a manual redirect's Location, sending redirect: manual, and releases the body unread", async () => {
    const body = trackedBody(["<a href=...>moved</a>"]);
    const fake = answering(() => new Response(body.stream, { status: 307, headers: { Location: "/track/1" } }));
    const answer = await ask(fake.fetch, TARGET, { label: "X", read: "none", redirect: "manual" });
    expect(answer).toMatchObject({ kind: "redirected", status: 307, location: "/track/1" });
    expect(fake.requests[0]?.init?.redirect).toBe("manual");
    expect(body.pulls()).toBe(0);
    expect(body.cancelled()).toBe(true);
  });

  it("calls a redirect without a Location failed", async () => {
    const answer = await ask(answering(() => new Response("", { status: 302 })).fetch, TARGET, {
      label: "X",
      read: "none",
      redirect: "manual",
    });
    expect(answer).toMatchObject({ kind: "failed", status: 302, error: { message: "X answered 302" } });
  });

  it("answers a 2xx with no body when asked to read none, and releases it unread", async () => {
    const body = trackedBody(["<html>landing</html>"]);
    const answer = await ask(answering(() => new Response(body.stream)).fetch, TARGET, { label: "X", read: "none" });
    expect(answer).toEqual({ kind: "answered", body: null });
    expect(body.pulls()).toBe(0);
    expect(body.cancelled()).toBe(true);
  });

  it("calls a 404 missing, names who answered, and releases the body unread", async () => {
    const body = trackedBody(["not here"]);
    const answer = await ask(answering(() => new Response(body.stream, { status: 404 })).fetch, TARGET, JSON_READ);
    expect(answer).toMatchObject({ kind: "missing", status: 404, error: { message: "X answered 404" } });
    expect(body.pulls()).toBe(0);
    expect(body.cancelled()).toBe(true);
  });

  it.each([503, 403])(
    "calls any other status failed with that status, and releases the body unread (%d)",
    async (status) => {
      const body = trackedBody(["<html>error</html>"]);
      const answer = await ask(answering(() => new Response(body.stream, { status })).fetch, TARGET, HEAD_READ);
      expect(answer).toMatchObject({ kind: "failed", status, error: { message: `X answered ${status}` } });
      expect(errorOf(answer)).toBeInstanceOf(Error);
      expect(body.pulls()).toBe(0);
      expect(body.cancelled()).toBe(true);
    },
  );

  it.each([
    [429, { "Retry-After": "28" }, 28],
    [403, {}, 60],
  ])(
    "calls a status the caller names as a refusal refused, with its Retry-After, and releases the body unread (%d)",
    async (status, headers: Readonly<Record<string, string>>, seconds) => {
      const body = trackedBody(["slow down"]);
      const answer = await ask(answering(() => new Response(body.stream, { status, headers })).fetch, TARGET, {
        ...JSON_READ,
        refuses: [403, 429],
      });
      expect(answer).toMatchObject({
        kind: "refused",
        status,
        retryAfterSeconds: seconds,
        error: { message: `X answered ${status}` },
      });
      expect(body.pulls()).toBe(0);
      expect(body.cancelled()).toBe(true);
    },
  );

  it("reads a refusal's body when the caller asks, up to its limit", async () => {
    const options = { ...JSON_READ, refuses: [403], readRefusal: { maxBytes: 16 } };
    expect(await ask(refusing('{"why":"quota"}'), TARGET, options)).toMatchObject({
      kind: "refused",
      status: 403,
      body: '{"why":"quota"}',
    });
    expect(await ask(refusing("x".repeat(17)), TARGET, options)).toMatchObject({
      kind: "refused",
      status: 403,
      body: null,
    });
    expect(await ask(refusing('{"why":"quota"}'), TARGET, { ...JSON_READ, refuses: [403] })).toMatchObject({
      kind: "refused",
      body: null,
    });
  });

  it("still calls a refusal refused when its body can't be read", async () => {
    const broken = new ReadableStream({
      pull: (controller) => {
        controller.error(new TypeError("connection reset"));
      },
    });
    const answer = await ask(answering(() => new Response(broken, { status: 403 })).fetch, TARGET, {
      ...JSON_READ,
      refuses: [403],
      readRefusal: { maxBytes: 16 },
    });
    expect(answer).toMatchObject({ kind: "refused", status: 403, body: null });
  });

  it("calls a request that times out failed, keeping the timeout's own error", async () => {
    const timeout = new DOMException("The operation was aborted due to timeout", "TimeoutError");
    const answer = await ask(rejecting(timeout), TARGET, JSON_READ);
    expect(answer).toMatchObject({ kind: "failed", status: null });
    expect(errorOf(answer)).toBe(timeout);
  });

  it("calls a request that can't reach the music app failed, keeping its own error", async () => {
    const down = new TypeError("network down");
    const answer = await ask(rejecting(down), TARGET, HEAD_READ);
    expect(answer).toMatchObject({ kind: "failed", status: null });
    expect(errorOf(answer)).toBe(down);
  });

  it("wraps a thrown value that isn't an Error", async () => {
    const answer = await ask(rejecting("boom"), TARGET, JSON_READ);
    expect(answer).toMatchObject({ kind: "failed", status: null, error: { message: "boom" } });
    expect(errorOf(answer)).toBeInstanceOf(Error);
  });

  it("calls a JSON body that doesn't parse failed, with the parser's own error", async () => {
    const answer = await ask(answering(() => new Response("<html>")).fetch, TARGET, JSON_READ);
    expect(answer).toMatchObject({
      kind: "failed",
      status: 200,
      error: { message: `Unexpected token '<', "<html>" is not valid JSON` },
    });
    expect(errorOf(answer)).toBeInstanceOf(SyntaxError);
  });

  it("fails a JSON body over the cap, unread when it declares its length", async () => {
    const body = trackedBody(["{}"]);
    const answer = await ask(
      answering(() => new Response(body.stream, { headers: { "Content-Length": "300000" } })).fetch,
      TARGET,
      JSON_READ,
    );
    expect(answer).toMatchObject({
      kind: "failed",
      status: 200,
      error: { message: "X answered more than 262144 bytes" },
    });
    expect(body.pulls()).toBe(0);
    expect(body.cancelled()).toBe(true);
  });

  it("fails a JSON body over the cap after reading it when it doesn't declare its length", async () => {
    const big = JSON.stringify({ padding: "x".repeat(300_000) });
    const response = new Response(big);
    expect(response.headers.get("Content-Length")).toBeNull();
    const answer = await ask(answering(() => response).fetch, TARGET, JSON_READ);
    expect(answer).toMatchObject({
      kind: "failed",
      status: 200,
      error: { message: "X answered more than 262144 bytes" },
    });
  });

  it.each([
    ["JSON", (fetcher: Fetcher) => ask(fetcher, TARGET, JSON_READ)],
    ["head", (fetcher: Fetcher) => ask(fetcher, TARGET, HEAD_READ)],
  ])("calls a body that breaks off mid-read failed, with the read's own error (%s)", async (_, askWith) => {
    const broken = new TypeError("connection reset");
    const body = trackedBody(['{"title":"<head>'], { failWith: broken });
    const answer = await askWith(answering(() => new Response(body.stream)).fetch);
    expect(answer).toMatchObject({ kind: "failed", status: 200 });
    expect(errorOf(answer)).toBe(broken);
  });
});

function chunked(parts: readonly string[]): Response {
  const encoder = new TextEncoder();
  return new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        for (const part of parts) controller.enqueue(encoder.encode(part));
        controller.close();
      },
    }),
  );
}

describe("readUntil", () => {
  it("stops at the marker and drops the rest", async () => {
    expect(await readUntil(chunked(["<head><title>x</title></head>", "<body>big</body>"]), "</head>", 1024)).toBe(
      "<head><title>x</title></head>",
    );
  });

  it("finds a marker split across two chunks", async () => {
    expect(await readUntil(chunked(["<head>a</he", "ad><body>"]), "</head>", 1024)).toBe("<head>a</head>");
  });

  it("gives up at the byte limit and returns what it has", async () => {
    const text = await readUntil(chunked(["a".repeat(600), "b".repeat(600), "c".repeat(600)]), "</head>", 1000);
    expect(text.length).toBe(1200);
  });

  it("returns the whole body when the marker never comes", async () => {
    expect(await readUntil(chunked(["one", "two"]), "</head>", 1024)).toBe("onetwo");
    expect(await readUntil(new Response(null), "</head>", 1024)).toBe("");
  });

  describe("with a marker to pass first", () => {
    const JSON_LD = '<script type="application/ld+json">';

    it("stops at the first marker after it, not at one before it", async () => {
      const page = `<script src="a.js"></script>${JSON_LD}{"name":"x"}</script><script>late</script>`;
      expect(await readUntil(chunked([page]), "</script>", 1024, JSON_LD)).toBe(
        `<script src="a.js"></script>${JSON_LD}{"name":"x"}</script>`,
      );
    });

    it("finds both markers split across chunks", async () => {
      const parts = ['<script></script><script type="application/l', 'd+json">{}</scr', "ipt><body>"];
      expect(await readUntil(chunked(parts), "</script>", 1024, JSON_LD)).toBe(
        `<script></script>${JSON_LD}{}</script>`,
      );
    });

    it("finds the end in the same chunk the start arrives in, after an earlier chunk's end", async () => {
      const parts = ["<script></script>", `${JSON_LD}{}</script><body>`];
      expect(await readUntil(chunked(parts), "</script>", 1024, JSON_LD)).toBe(
        `<script></script>${JSON_LD}{}</script>`,
      );
    });

    it("reads to the byte limit when the first marker never comes", async () => {
      const text = await readUntil(
        chunked(["<script></script>".repeat(40), "<script></script>".repeat(40)]),
        "</script>",
        600,
        JSON_LD,
      );
      expect(text.length).toBe(680);
    });
  });
});

describe("readAll", () => {
  it("reads a body within the limit", async () => {
    expect(await readAll(new Response("hello"), 10)).toBe("hello");
  });

  it("refuses a body that declares or turns out to be more than the limit", async () => {
    expect(await readAll(new Response("x".repeat(50), { headers: { "Content-Length": "50" } }), 10)).toBeNull();
    expect(await readAll(chunked(["x".repeat(50)]), 10)).toBeNull();
  });
});

describe("readSmall", () => {
  it("reads a short body", async () => {
    expect(await readSmall(chunked(["url=", "abc"]).body, 100)).toBe("url=abc");
    expect(await readSmall(null, 100)).toBe("");
  });

  it("stops as soon as the body is over the limit, without reading the rest", async () => {
    let pulled = 0;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled++;
        controller.enqueue(new Uint8Array(64));
      },
    });
    expect(await readSmall(endless, 100)).toBeNull();
    expect(pulled).toBeLessThan(10);
  });
});

describe("small parsers", () => {
  it("reads meta tags in either attribute order and decodes entities", () => {
    expect(metaContent('<meta property="og:title" content="A &amp; B"/>', "og:title")).toBe("A & B");
    expect(metaContent("<meta content='x' name='music:duration'>", "music:duration")).toBe("x");
    expect(metaContent('<meta property="og:title:alt" content="no"/>', "og:title")).toBeNull();
    expect(decodeEntities("&#233;&#xE9;&quot;&unknown;")).toBe('éé"&unknown;');
  });

  it("parses ISO 8601 durations", () => {
    expect(isoDurationMs("PT3M34S")).toBe(214_000);
    expect(isoDurationMs("PT1H2M3S")).toBe(3_723_000);
    expect(isoDurationMs("PT45S")).toBe(45_000);
    expect(isoDurationMs("3:34")).toBeNull();
    expect(isoDurationMs("PT")).toBeNull();
    expect(isoDurationMs()).toBeNull();
  });

  it("reads Retry-After with a fallback and a ceiling", () => {
    expect(retryAfterSeconds(new Response(null, { headers: { "Retry-After": "28" } }))).toBe(28);
    expect(retryAfterSeconds(new Response(null))).toBe(60);
    expect(retryAfterSeconds(new Response(null, { headers: { "Retry-After": "99999" } }))).toBe(600);
  });
});
