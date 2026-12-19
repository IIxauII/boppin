import { describe, expect, it } from "vitest";
import { LONGEST_PASTE } from "@boppin/paste";
import { landingPage, refusedPaste } from "./landing-pages";
import { pageOf, the } from "./page";
import { ORIGIN } from "./requests";

const ID = "Ab3dE9xZ";

describe("landingRoute: GET /", () => {
  it.each([`/?r=${ID}`, "/?r=AAAAAAAA", `/?r=${ID}&stopped=tidal`])(
    "redirects %s for good to its bop page, held back from Auto-open",
    (path) => {
      const response = landingPage(path);
      expect(response.status).toBe(301);
      expect(response.headers.get("Location")).toBe(`/s/${new URL(path, ORIGIN).searchParams.get("r")}?show=1`);
    },
  );

  it.each(["/", "/?stopped=tidal", "/?r=", "/?r=nope", "/?r=%2F%2Fevil.example"])(
    "shows the paste box for %s",
    async (path) => {
      const response = landingPage(path);
      expect(response.status).toBe(200);
      const page = await pageOf(response);
      expect(page.querySelectorAll("form.convert")).toHaveLength(1);
      expect(page.querySelectorAll('[role="alert"]')).toEqual([]);
    },
  );

  it(`takes at most ${LONGEST_PASTE} characters in the box without the page's script, and the script lifts that`, async () => {
    const page = await pageOf(landingPage("/"));
    expect(the(page, "input#url").getAttribute("maxlength")).toBe(String(LONGEST_PASTE));
    expect(the(page, "body script").rawText).toContain('form.elements.url.removeAttribute("maxlength")');
  });
});

const boxAfter = async (pasted: string): Promise<string | undefined> =>
  the(await pageOf(refusedPaste(pasted)), "input#url").getAttribute("value");

describe("pasteFailedPage", () => {
  it("puts a paste of up to 2048 characters back whole, spaces and all", async () => {
    const pasted = ` ${"a".repeat(2046)} `;
    expect(await boxAfter(pasted)).toBe(pasted);
  });

  it("puts back only the first 2048 characters of a longer paste", async () => {
    expect(await boxAfter("a".repeat(5000))).toBe("a".repeat(2048));
  });
});
