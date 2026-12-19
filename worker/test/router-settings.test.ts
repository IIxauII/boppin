import { beforeEach, describe, expect, it } from "vitest";
import { eachSays, pageOf, says, textOf } from "@boppin/website/test/page";
import { resetBops } from "./bops";
import { setup, type Requester } from "./router-setup";

beforeEach(resetBops);

const IPHONE =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1";
const ANDROID =
  "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/137.0.0.0 Mobile Safari/537.36";

const settings = async (request: Requester, init: RequestInit = {}) => pageOf(await request("/settings", init));

describe("what a request says about its reader, on Settings", () => {
  it("orders the music apps for the reader's country", async () => {
    const { request } = setup();
    const page = await settings(request, { cf: { country: "CN" } });
    expect(eachSays(page, "details.open-links li .name").slice(0, 3)).toEqual([
      "Ask each time",
      "QQ Music",
      "Apple Music",
    ]);
  });

  it("ends on the boppin app's card for the reader's device", async () => {
    const { request } = setup();
    const card = async (userAgent: string) =>
      eachSays(await settings(request, { headers: { "User-Agent": userAgent } }), ".app-card h2");
    expect(await card(IPHONE)).toEqual(["boppin for iPhone"]);
    expect(await card(ANDROID)).toEqual(["boppin for Android"]);
  });
});

const SAVED_FOR_A_YEAR = (musicApp: string) =>
  `saved-music-app=${musicApp}; Path=/; Max-Age=31536000; Secure; HttpOnly; SameSite=Lax`;

async function addressOf(request: Requester, choice: string, init: RequestInit = {}): Promise<string> {
  const rows = (await settings(request, init)).querySelectorAll("details.open-links li > a");
  return rows.find((row) => textOf(row) === choice)!.getAttribute("href")!;
}

describe("picking on the Settings page", () => {
  it("saves a music app for a year and goes back to Settings, which names it, folded and with no notice", async () => {
    const { request } = setup();
    const spotify = { headers: { Cookie: "saved-music-app=spotify" } };
    const response = await request(await addressOf(request, "Apple Music", spotify), spotify);
    expect(response.status).toBe(302);
    expect(response.headers.get("Set-Cookie")).toBe(SAVED_FOR_A_YEAR("apple"));
    expect(response.headers.get("Location")).toBe("/settings");

    const page = await settings(request, { headers: { Cookie: "saved-music-app=apple" } });
    expect(says(page, "summary .value")).toBe("Apple Music");
    expect(page.querySelectorAll("details[open], .notice")).toEqual([]);
  });

  it("saves a first music app for a browser that has none", async () => {
    const { request } = setup();
    const response = await request(await addressOf(request, "Tidal"));
    expect(response.headers.get("Set-Cookie")).toBe(SAVED_FOR_A_YEAR("tidal"));
    expect(response.headers.get("Location")).toBe("/settings");
  });

  it("Ask each time clears the Saved music app and goes back to Settings, which names Ask each time", async () => {
    const { request } = setup();
    const spotify = { headers: { Cookie: "saved-music-app=spotify" } };
    const response = await request(await addressOf(request, "Ask each time", spotify), spotify);
    expect(response.headers.get("Set-Cookie")).toBe(
      "saved-music-app=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax",
    );
    expect(response.headers.get("Location")).toBe("/settings");
    const page = await pageOf(await request(response.headers.get("Location")!));
    expect(says(page, "summary .value")).toBe("Ask each time");
    expect(page.querySelectorAll(".notice")).toEqual([]);
  });
});
