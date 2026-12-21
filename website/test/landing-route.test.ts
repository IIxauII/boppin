import { describe, expect, it } from "vitest";
import { landingPage } from "./landing-pages";
import { pageOf } from "./page";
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
});
