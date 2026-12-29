import { beforeEach, describe, expect, it } from "vitest";
import { links, meta, pageOf, says, the } from "@boppin/website/test/page";
import { resetBops } from "./bops";
import { SPOTIFY_LINK, APPLE_LINK } from "./song-links";
import { setup, paste, seeded } from "./router-setup";

beforeEach(resetBops);

describe("saving a music app on a bop page", () => {
  it("saving a music app through the bar keeps it a year, confirms it with Undo, and Undo says it stopped", async () => {
    const { id, request } = await seeded();
    const page = await pageOf(await request(`/s/${id}`));
    const save = the(page, '[data-music-app="deezer"]').attributes["data-save"];
    expect(save).toBeDefined();

    const saving = await request(save!);
    expect(saving.status).toBe(302);
    expect(saving.headers.get("Location")).toBe(`/s/${id}?show=1&saved=deezer`);
    expect(saving.headers.get("Set-Cookie")).toBe(
      "saved-music-app=deezer; Path=/; Max-Age=31536000; Secure; HttpOnly; SameSite=Lax",
    );

    const confirmed = await pageOf(
      await request(saving.headers.get("Location")!, { headers: { Cookie: "saved-music-app=deezer" } }),
    );
    expect(says(confirmed, ".notice")).toBe("Done. In this browser, boppin links now go straight to Deezer. Undo");
    const [undo] = links(the(confirmed, ".notice"));

    const undone = await request(undo![1]!, { headers: { Cookie: "saved-music-app=deezer" } });
    expect(undone.headers.get("Set-Cookie")).toBe(
      "saved-music-app=; Path=/; Max-Age=0; Secure; HttpOnly; SameSite=Lax",
    );
    const back = await pageOf(await request(undone.headers.get("Location")!));
    expect(says(back, ".notice")).toBe("Links won't open in Deezer automatically any more.");
    expect(says(back, "h1")).toBe("Never Gonna Give You Up");
  });

  it("never sets the cookie on HEAD or on a cross-site request", async () => {
    const { id, request } = await seeded();
    const head = await request(`/s/${id}?music-app=deezer`, { method: "HEAD" });
    expect(head.status).toBe(200);
    expect(head.headers.get("Set-Cookie")).toBeNull();

    const crossSite = await request(`/s/${id}?music-app=deezer`, {
      headers: { "Sec-Fetch-Site": "cross-site" },
    });
    expect(crossSite.status).toBe(200);
    expect(crossSite.headers.get("Set-Cookie")).toBeNull();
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

  it("shows the page when the Saved music app only has a search link, and offers to stop auto-opening", async () => {
    const { id, request } = await seeded();
    const response = await request(`/s/${id}`, { headers: { Cookie: "saved-music-app=tidal" } });
    expect(response.status).toBe(200);
    const page = await pageOf(response);
    expect(links(the(page, "footer"))).toContainEqual(["Stop auto-opening Tidal", `/change?id=${id}`]);
  });

  it("ignores an svc cookie from before the rename: the bop page, no Auto-open", async () => {
    const { id, request } = await seeded();
    const response = await request(`/s/${id}`, { headers: { Cookie: "svc=deezer" } });
    expect(response.status).toBe(200);
    expect(says(await pageOf(response), "h1")).toBe("Never Gonna Give You Up");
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
    expect(meta(await pageOf(response), "og:title")).toBe("Never Gonna Give You Up – Rick Astley");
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

  it("remembers that the bop page asked its question, and shows nothing", async () => {
    const { request } = setup();
    const response = await request("/change?asked=1");
    expect(response.status).toBe(204);
    expect(response.headers.get("Set-Cookie")).toBe(
      "saved-music-app=asked; Path=/; Max-Age=31536000; Secure; HttpOnly; SameSite=Lax",
    );
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  });

  it("says which music app stopped auto-opening on the bop page, and nothing on the landing page", async () => {
    const { request } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    const stopped = await pageOf(await request(`/s/${id}?stopped=tidal`));
    expect(says(stopped, ".notice")).toBe("Links won't open in Tidal automatically any more.");
    const landing = await pageOf(await request("/?stopped=tidal"));
    expect(landing.querySelectorAll(".notice")).toEqual([]);
  });

  it("leaves a bop page's Stop auto-opening going back to that bop page with its notice", async () => {
    const { request } = setup();
    const id = await paste(request, SPOTIFY_LINK);
    const bopPage = await pageOf(await request(`/s/${id}?show=1`, { headers: { Cookie: "saved-music-app=deezer" } }));
    const stop = links(the(bopPage, "footer")).find(([said]) => said === "Stop auto-opening Deezer");
    const response = await request(stop![1]!, { headers: { Cookie: "saved-music-app=deezer" } });
    expect(response.headers.get("Location")).toBe(`/s/${id}?stopped=deezer`);
    const back = await pageOf(await request(response.headers.get("Location")!));
    expect(says(back, ".notice")).toBe("Links won't open in Deezer automatically any more.");
  });
});

describe("GET /change guards", () => {
  it("refuses HEAD with 405 and Allow: GET, setting no cookie", async () => {
    const { request } = setup();
    for (const path of ["/change", "/change?id=Ab3dE9xZ", "/change?music-app=deezer", "/change?asked=1"]) {
      const response = await request(path, { method: "HEAD", headers: { Cookie: "saved-music-app=deezer" } });
      expect(response.status, path).toBe(405);
      expect(response.headers.get("Allow"), path).toBe("GET");
      expect(response.headers.get("X-Content-Type-Options"), path).toBe("nosniff");
      expect(response.headers.get("Cache-Control"), path).toBe("no-store");
      expect(response.headers.get("Set-Cookie"), path).toBeNull();
    }
  });

  it("never mutates the cookie on a cross-site GET", async () => {
    const { request } = setup();
    const headers = { "Sec-Fetch-Site": "cross-site", Cookie: "saved-music-app=deezer" };

    const backToBop = await request("/change?id=Ab3dE9xZ", { headers });
    expect(backToBop.status).toBe(302);
    expect(backToBop.headers.get("Location")).toBe("/s/Ab3dE9xZ");
    expect(backToBop.headers.get("Set-Cookie")).toBeNull();

    const saveAttempt = await request("/change?music-app=tidal", { headers });
    expect(saveAttempt.status).toBe(302);
    expect(saveAttempt.headers.get("Location")).toBe("/settings");
    expect(saveAttempt.headers.get("Set-Cookie")).toBeNull();

    const askedAttempt = await request("/change?asked=1", { headers: { "Sec-Fetch-Site": "cross-site" } });
    expect(askedAttempt.status).toBe(204);
    expect(askedAttempt.headers.get("Set-Cookie")).toBeNull();
  });
});
