import { describe, expect, it } from "vitest";
import { type Answer, answersIn, isPage } from "../compare-pages/answer.ts";
import { answerDifferences, lineDifferences, reportLines } from "../compare-pages/differences.ts";

const REDIRECT: Answer = {
  name: "www.",
  url: "https://www.boppin.test/",
  status: 308,
  headers: [
    ["cache-control", "public, max-age=86400"],
    ["location", "https://boppin.test/"],
  ],
  body: "",
};

function reported(answer: Answer): unknown {
  return { testResults: [{ assertionResults: [{ status: "passed", meta: { answer } }] }] };
}

const withNonce = (nonce: string): Answer => ({
  ...REDIRECT,
  headers: [["content-security-policy", `style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'`]],
  body: `<style nonce="${nonce}"></style><script nonce="${nonce}"></script>`,
});

const withCookies = (second: string): Answer => ({
  ...REDIRECT,
  headers: [
    ["set-cookie", "a=1"],
    ["set-cookie", second],
  ],
});

const withPolicy = (images: string, frames: string): Answer => ({
  ...REDIRECT,
  headers: [["content-security-policy", `${images}; script-src ${"https://example.com ".repeat(20)}; ${frames}`]],
});

const longScript = (word: string) => `${"a".repeat(5000)}${word}${"b".repeat(5000)}`;

describe("reading a version's answers", () => {
  it("evens out the nonce the policy names, wherever the answer holds it", () => {
    expect(answersIn(reported(withNonce("a+b=="))).get("www.")).toEqual(
      answersIn(reported(withNonce("c/d=="))).get("www."),
    );
  });

  it("keeps a nonce the policy doesn't name, as the browser would refuse it", () => {
    const answer: Answer = {
      ...REDIRECT,
      headers: [["content-security-policy", "style-src 'nonce-one'"]],
      body: '<style nonce="two"></style>',
    };
    expect(answersIn(reported(answer)).get("www.")?.body).toBe('<style nonce="two"></style>');
  });

  it("fails on a request that got no answer, naming it", () => {
    const report = { testResults: [{ assertionResults: [{ status: "failed", title: "Settings", meta: {} }] }] };
    expect(() => answersIn(report)).toThrow("Settings");
  });

  it("fails on a report with no answers in it", () => {
    expect(() => answersIn({ testResults: [] })).toThrow("no answers");
  });

  it("knows a page by its type", () => {
    const typed = (type: string): Answer => ({ ...REDIRECT, headers: [["content-type", type]] });
    expect(isPage(typed("text/html; charset=utf-8"))).toBe(true);
    expect(isPage(typed("text/markdown; charset=utf-8"))).toBe(false);
    expect(isPage(REDIRECT)).toBe(false);
  });
});

describe("what differs between two answers", () => {
  it("is nothing for the same answer", () => {
    expect(answerDifferences(REDIRECT, { ...REDIRECT })).toEqual([]);
  });

  it("names a status", () => {
    expect(answerDifferences(REDIRECT, { ...REDIRECT, status: 301 })).toEqual(["status: 308 → 301"]);
  });

  it("names a header that changed, came or went", () => {
    const here: Answer = {
      ...REDIRECT,
      headers: [
        ["cache-control", "no-store"],
        ["vary", "Accept"],
      ],
    };
    expect(answerDifferences(REDIRECT, here)).toEqual([
      "header: cache-control: public, max-age=86400 → cache-control: no-store",
      "header: location: https://boppin.test/ → gone",
      "header: new → vary: Accept",
    ]);
  });

  it("names each of two cookies", () => {
    expect(answerDifferences(withCookies("b=1"), withCookies("b=2"))).toEqual([
      "header: set-cookie: b=1 → set-cookie: b=2",
    ]);
  });

  it("names the lines of a text that differ, and leaves a page's body to its elements", () => {
    const markdown: Answer = { ...REDIRECT, headers: [["content-type", "text/markdown"]], body: "# boppin\n\nPaste" };
    expect(answerDifferences(markdown, { ...markdown, body: "# boppin\n\nPost" })).toEqual(["text: Paste → Post"]);
    const page: Answer = { ...REDIRECT, headers: [["content-type", "text/html"]], body: "<p>" };
    expect(answerDifferences(page, { ...page, body: "<P>" })).toEqual([]);
  });
});

it("names each directive of the policy that changed, however far apart", () => {
  const main = withPolicy("img-src 'self'", "frame-ancestors 'none'");
  expect(answerDifferences(main, withPolicy("img-src data:", "frame-ancestors 'self'"))).toEqual([
    "header: content-security-policy: img-src 'self' → content-security-policy: img-src data:",
    expect.stringContaining("frame-ancestors 'self'"),
  ]);
});

describe("what differs between two lists of lines", () => {
  it("is the one line that came, whatever follows it", () => {
    expect(lineDifferences("element", ["<main>", "<p>", "<a>"], ["<main>", "<h1>", "<p>", "<a>"])).toEqual([
      "element: new → <h1>",
    ]);
  });

  it("pairs the lines that changed in one place", () => {
    expect(lineDifferences("element", ["<main>", '"Saved. "', "<a>"], ["<main>", '"Saved."', "<a>"])).toEqual([
      'element: "Saved. " → "Saved."',
    ]);
  });

  it("cuts a long line down to where it starts to differ", () => {
    const [difference = ""] = lineDifferences("element", [longScript("one")], [longScript("two")]);
    expect(difference).toContain("one");
    expect(difference).toContain("two");
    expect(difference.length).toBeLessThan(400);
  });
});

describe("the report", () => {
  it("says each difference once, with every request that has it", () => {
    const differences = new Map([
      ["landing page (English)", ["status: 200 → 500"]],
      ["Settings (English)", []],
      ["landing page (German)", ["status: 200 → 500", "header: new → vary: Accept"]],
    ]);
    expect(reportLines(differences)).toEqual([
      "status: 200 → 500",
      "    landing page (English)",
      "    landing page (German)",
      "header: new → vary: Accept",
      "    landing page (German)",
      "2 of 3 requests are answered differently.",
    ]);
  });

  it("says so when nothing differs", () => {
    expect(reportLines(new Map([["landing page (English)", []]]))).toEqual(["No difference in 1 request."]);
  });
});
