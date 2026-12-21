import { describe, expect, it } from "vitest";
import { drawnOnce, markupOf } from "../src/components/markup";
import { withElements } from "../src/components/with-elements";

function Waits() {
  return Promise.resolve(<b>late</b>);
}

describe("markupOf", () => {
  it("writes an element out, its texts escaped", () => {
    expect(markupOf(<p title={'"a"'}>{"<b> & c"}</p>)).toBe('<p title="&quot;a&quot;">&lt;b&gt; &amp; c</p>');
  });

  it("throws on a component that waits, called or deep in a page", () => {
    expect(() => markupOf(Waits())).toThrow("waits");
    expect(() =>
      markupOf(
        <main>
          <Waits />
        </main>,
      ),
    ).toThrow("waits");
  });
});

describe("drawnOnce", () => {
  it("goes into an element as the markup it is", () => {
    const dot = drawnOnce(
      <svg>
        <circle r="1" />
      </svg>,
    );
    expect(markupOf(<p>{dot}</p>)).toBe('<p><svg><circle r="1"></circle></svg></p>');
  });
});

const wrote = (values: { readonly mail: string; readonly list: string }) =>
  `Write to ${values.mail} <now>, or see ${values.list}.`;

describe("withElements", () => {
  it("puts each element where the text names it, keeps the gaps around it and escapes the rest", () => {
    expect(
      markupOf(<p>{withElements(wrote, { mail: <a href="mailto:a@b.c">a@b.c</a>, list: <a href="/l">it</a> })}</p>),
    ).toBe('<p>Write to <a href="mailto:a@b.c">a@b.c</a> &lt;now&gt;, or see <a href="/l">it</a>.</p>');
  });
});
