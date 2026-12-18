import { beforeEach, describe, expect, it } from "vitest";
import { resetBops } from "./bops";
import { SPOTIFY_LINK, APPLE_LINK } from "./song-links";
import { ORIGIN, setup, paste, seeded } from "./router-requests";

beforeEach(resetBops);

describe("saving a music app on a bop page", () => {
  it("offers saving a music app only through the bar, whose Yes link each music app button carries", async () => {
    const { id, request } = await seeded();
    const page = await (await request(`/s/${id}`)).text();
    expect(page).not.toContain(`href="/s/${id}?music-app=`);
    expect(page).toMatch(
      new RegExp(
        `<a class="music-app music-app-deezer" [^>]*data-music-app="deezer" data-name="Deezer" data-save="/s/${id}\\?music-app=deezer">`,
        "u",
      ),
    );
    expect(page).toContain(
      "<p>Go straight to <span data-save-offer-name></span> next time? boppin links will skip this page.</p>",
    );
    expect(page).toMatch(/<a class="btn yes" data-save-offer-yes [^>]*>Yes, skip it<\/a>/u);
    expect(page).toMatch(/<button class="btn no" [^>]*data-save-offer-no>Not now<\/button>/u);
  });

  it("saving a music app through the bar keeps it a year, confirms it with Undo, and Undo says it stopped", async () => {
    const { id, request } = await seeded();
    const page = await (await request(`/s/${id}`)).text();
    const save = new RegExp(`data-music-app="deezer" [^>]*data-save="([^"]+)"`, "u").exec(page)?.[1];
    expect(save).toBeDefined();

    const saving = await request(save!);
    expect(saving.status).toBe(302);
    expect(saving.headers.get("Location")).toBe(`/s/${id}?show=1&saved=deezer`);
    expect(saving.headers.get("Set-Cookie")).toBe(
      "saved-music-app=deezer; Path=/; Max-Age=31536000; Secure; HttpOnly; SameSite=Lax",
    );

    const confirmed = await (
      await request(saving.headers.get("Location")!, { headers: { Cookie: "saved-music-app=deezer" } })
    ).text();
    const undo = `<a href="/change?id=${id}" rel="nofollow">Undo</a>`;
    expect(confirmed).toContain(`Done. In this browser, boppin links now go straight to Deezer. ${undo}`);
    expect(confirmed).not.toContain("Links open in Deezer for you");

    const undone = await request(`/change?id=${id}`, { headers: { Cookie: "saved-music-app=deezer" } });
    expect(undone.headers.get("Set-Cookie")).toBe(
      "saved-music-app=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax",
    );
    const back = await (await request(undone.headers.get("Location")!)).text();
    expect(back).toContain("Links won&#39;t open in Deezer automatically any more.");
    expect(back).toContain(`<h1 class="title">Never Gonna Give You Up</h1>`);
  });
});

describe("Auto-open on a bop page", () => {
  it("auto-opens the Saved music app's track link, among other cookies", async () => {
    const { id, request } = await seeded();
    const response = await request(`/s/${id}`, { headers: { Cookie: "theme=dark; saved-music-app=apple; other=1" } });
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe(APPLE_LINK);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("shows the page with no notice when the Saved music app only has a search link, and offers to stop auto-opening", async () => {
    const { id, request } = await seeded();
    const response = await request(`/s/${id}`, { headers: { Cookie: "saved-music-app=tidal" } });
    expect(response.status).toBe(200);
    const page = await response.text();
    expect(page).not.toContain('class="notice"');
    expect(page).not.toContain("no exact match");
    expect(page).toContain(`<a href="/change?id=${id}" rel="nofollow">Stop auto-opening Tidal</a>`);
  });

  it("ignores an svc cookie from before the rename: the bop page, no Auto-open", async () => {
    const { id, request } = await seeded();
    const response = await request(`/s/${id}`, { headers: { Cookie: "svc=deezer" } });
    expect(response.status).toBe(200);
    const page = await response.text();
    expect(page).toContain(`<h1 class="title">Never Gonna Give You Up</h1>`);
    expect(page).not.toContain("Links open in");
    expect(page).not.toContain("/change?id=");
  });

  it.each([
    // iMessage's link preview fetcher
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0",
    "WhatsApp/2.23.20.0 A",
  ])("gives the preview bot %j the page with Open Graph tags, even with a music app saved", async (userAgent) => {
    const { id, request } = await seeded();
    const response = await request(`/s/${id}`, {
      headers: { "User-Agent": userAgent, Cookie: "saved-music-app=deezer" },
    });
    expect(response.status).toBe(200);
    const page = await response.text();
    expect(page).toContain('<meta property="og:title" content="Never Gonna Give You Up – Rick Astley">');
    expect(page).toContain(
      '<meta property="og:image" content="https://i.scdn.co/image/ab67616d0000b273255e131abc1410833be95673">',
    );
    expect(page).toContain(`<meta property="og:url" content="${ORIGIN}/s/${id}">`);
  });
});

describe("GET /change", () => {
  it("clears the cookie and returns to the bop page, naming the music app it stopped", async () => {
    const { request } = setup();
    const response = await request("/change?id=Ab3dE9xZ", { headers: { Cookie: "saved-music-app=deezer" } });
    expect(response.status).toBe(302);
    expect(response.headers.get("Location")).toBe("/s/Ab3dE9xZ?stopped=deezer");
    expect(response.headers.get("Set-Cookie")).toBe(
      "saved-music-app=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax",
    );
  });

  it("says which music app stopped auto-opening on the bop page, and nothing on the landing page", async () => {
    const { request } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    const message = "Links won&#39;t open in Tidal automatically any more.";
    expect(await (await request(`/s/${id}?stopped=tidal`)).text()).toContain(message);
    expect(await (await request("/?stopped=tidal")).text()).not.toContain(message);
  });

  it("leaves a bop page's Stop auto-opening going back to that bop page with its notice", async () => {
    const { request } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    const bopPage = await (await request(`/s/${id}?show=1`, { headers: { Cookie: "saved-music-app=deezer" } })).text();
    expect(bopPage).toContain(`<a href="/change?id=${id}" rel="nofollow">Stop auto-opening Deezer</a>`);
    const response = await request(`/change?id=${id}`, { headers: { Cookie: "saved-music-app=deezer" } });
    expect(response.headers.get("Location")).toBe(`/s/${id}?stopped=deezer`);
    expect(await (await request(response.headers.get("Location")!)).text()).toContain(
      "Links won&#39;t open in Deezer automatically any more.",
    );
  });
});
