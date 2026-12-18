import { describe, expect, it } from "vitest";
import { LONGEST_PASTE } from "@boppin/paste";
import { landingRoute, pasteFailedPage } from "../src/landing-route";
import { SOURCE_MUSIC_APPS } from "./source-music-apps";

const ORIGIN = "https://boppin.test";
const ID = "Ab3dE9xZ";

function visit(path: string): Response {
  const request = new Request(`${ORIGIN}${path}`);
  return landingRoute(request, new URL(request.url), SOURCE_MUSIC_APPS);
}

describe("landingRoute: GET /", () => {
  it.each([`/?r=${ID}`, "/?r=AAAAAAAA", `/?r=${ID}&stopped=tidal`])(
    "redirects %s for good to its bop page, held back from Auto-open",
    (path) => {
      const response = visit(path);
      expect(response.status).toBe(301);
      expect(response.headers.get("Location")).toBe(`/s/${new URL(path, ORIGIN).searchParams.get("r")}?show=1`);
    },
  );

  it.each(["/", "/?stopped=tidal", "/?r=", "/?r=nope", "/?r=%2F%2Fevil.example"])(
    "shows the paste box for %s",
    async (path) => {
      const response = visit(path);
      expect(response.status).toBe(200);
      expect(await response.text()).toContain('<form class="convert"');
    },
  );

  it(`takes at most ${LONGEST_PASTE} characters in the box without the page's script, and the script lifts that`, async () => {
    const page = await visit("/").text();
    expect(page).toContain(`maxlength="${LONGEST_PASTE}"`);
    expect(page).toContain('form.elements.url.removeAttribute("maxlength")');
  });
});

describe("pasteFailedPage", () => {
  function failed(pasted: string): Promise<string> {
    const request = new Request(`${ORIGIN}/api/paste`, { method: "POST" });
    return pasteFailedPage(request, new URL(request.url), {
      pasted,
      message: () => "No.",
      status: 400,
      sourceMusicApps: SOURCE_MUSIC_APPS,
    }).text();
  }

  it("puts a paste of up to 2048 characters back whole, spaces and all", async () => {
    const pasted = ` ${"a".repeat(2046)} `;
    expect(await failed(pasted)).toContain(`value="${pasted}"`);
  });

  it("puts back only the first 2048 characters of a longer paste", async () => {
    const page = await failed("a".repeat(5000));
    expect(page).toContain(`value="${"a".repeat(2048)}"`);
  });
});
