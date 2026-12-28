import { describe, expect, it } from "vitest";
import {
  decodeEntities,
  isoDurationMs,
  metaContent,
  readAll,
  readSmall,
  readUntil,
  retryAfterSeconds,
} from "../../src/http/http";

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
});

describe("readUntil with a marker to pass first", () => {
  const JSON_LD = '<script type="application/ld+json">';

  it("stops at the first marker after it, not at one before it", async () => {
    const page = `<script src="a.js"></script>${JSON_LD}{"name":"x"}</script><script>late</script>`;
    expect(await readUntil(chunked([page]), "</script>", 1024, JSON_LD)).toBe(
      `<script src="a.js"></script>${JSON_LD}{"name":"x"}</script>`,
    );
  });

  it("finds both markers split across chunks", async () => {
    const parts = ['<script></script><script type="application/l', 'd+json">{}</scr', "ipt><body>"];
    expect(await readUntil(chunked(parts), "</script>", 1024, JSON_LD)).toBe(`<script></script>${JSON_LD}{}</script>`);
  });

  it("finds the end in the same chunk the start arrives in, after an earlier chunk's end", async () => {
    const parts = ["<script></script>", `${JSON_LD}{}</script><body>`];
    expect(await readUntil(chunked(parts), "</script>", 1024, JSON_LD)).toBe(`<script></script>${JSON_LD}{}</script>`);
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
    let cancelled = false;
    const endless = new ReadableStream<Uint8Array>({
      pull(controller) {
        pulled++;
        controller.enqueue(new Uint8Array(64));
      },
      cancel() {
        cancelled = true;
      },
    });
    expect(await readSmall(endless, 100)).toBeNull();
    expect(pulled).toBeLessThan(10);
    expect(cancelled).toBe(true);
  });
});

describe("small parsers", () => {
  it("reads meta tags in either attribute order and decodes entities", () => {
    expect(metaContent('<meta property="og:title" content="A &amp; B"/>', "og:title")).toBe("A & B");
    expect(metaContent("<meta content='x' name='music:duration'>", "music:duration")).toBe("x");
    expect(metaContent('<meta property="og:title:alt" content="no"/>', "og:title")).toBeNull();
    expect(decodeEntities("&#233;&#xE9;&quot;&unknown;")).toBe('éé"&unknown;');
  });

  it("does not resolve Object.prototype properties as HTML entities", () => {
    expect(decodeEntities("&constructor; &amp;")).toBe("&constructor; &");
    expect(decodeEntities("&toString;&__proto__;")).toBe("&toString;&__proto__;");
  });

  it("keeps > inside quoted meta attributes and handles unclosed meta tags linearly", () => {
    expect(metaContent('<meta property="og:title" content="A > B">', "og:title")).toBe("A > B");
    expect(metaContent("<meta content='A > B' name='og:title'>", "og:title")).toBe("A > B");
    expect(metaContent('<meta property="og:title" content="it\'s > fine" />', "og:title")).toBe("it's > fine");
    expect(metaContent("<meta ".repeat(20_000), "og:title")).toBeNull();
  });

  it("parses ISO 8601 durations", () => {
    expect(isoDurationMs("PT3M34S")).toBe(214_000);
    expect(isoDurationMs("PT1H2M3S")).toBe(3_723_000);
    expect(isoDurationMs("PT45S")).toBe(45_000);
    expect(isoDurationMs("PT0S")).toBeNull();
    expect(isoDurationMs("PT00H00M00S")).toBeNull();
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
