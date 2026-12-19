import { describe, expect, it } from "vitest";
import { ask } from "../../src/http/http";
import type { Fetcher } from "../../src/lib/types";
import { trackedBody } from "../helpers";
import { TARGET, JSON_READ, HEAD_READ, answering, errorOf } from "./http-requests";

describe("ask: a body over the cap", () => {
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
});

describe("ask: a body that can't be read", () => {
  it("calls a JSON body that doesn't parse failed, with the parser's own error", async () => {
    const answer = await ask(answering(() => new Response("<html>")).fetch, TARGET, JSON_READ);
    expect(answer).toMatchObject({
      kind: "failed",
      status: 200,
      error: { message: `Unexpected token '<', "<html>" is not valid JSON` },
    });
    expect(errorOf(answer)).toBeInstanceOf(SyntaxError);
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
