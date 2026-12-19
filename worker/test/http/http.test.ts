import { describe, expect, it } from "vitest";
import { ask, USER_AGENT } from "../../src/http/http";
import type { Fetcher } from "../../src/lib/types";
import { trackedBody } from "../helpers";
import { TARGET, JSON_READ, HEAD_READ, answering, errorOf } from "./http-requests";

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
});

describe("ask: whatever the answer", () => {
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
});

describe("ask: a redirect, or an answer whose body isn't read", () => {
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
});

describe("ask: a status that is no answer", () => {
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
});

describe("ask: a status the caller calls a refusal", () => {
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
});

const refusing = (text: string) => answering(() => new Response(text, { status: 403 })).fetch;

describe("ask: a refusal's body", () => {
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
});

function rejecting(value: unknown): Fetcher {
  return () =>
    Promise.try(() => {
      throw value;
    });
}

describe("ask: a request that gets no answer", () => {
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
});
