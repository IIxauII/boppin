import { describe, expect, it } from "vitest";
import { matched } from "./helpers";
import { setup } from "./router-setup";
import { fetchStaticFile } from "./static-files";

describe("robots.txt", () => {
  it("lets search engines in, keeps them off /api/, says AI may use the pages, and points them at boppin.de's sitemap", async () => {
    const response = await fetchStaticFile("/robots.txt");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/plain; charset=utf-8");
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=86400");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(await response.text()).toBe(
      "User-agent: *\nAllow: /\nDisallow: /api/\nContent-Signal: search=yes, ai-input=yes, ai-train=yes\n\nSitemap: https://boppin.de/sitemap.xml\n",
    );
  });

  it("gives the same content signal as a page sent as Markdown", async () => {
    const page = await setup().request("/", { headers: { Accept: "text/markdown" } });
    const robots = await (await fetchStaticFile("/robots.txt")).text();
    expect(matched(/^Content-Signal: (.+)$/mu, robots)).toBe(page.headers.get("Content-Signal"));
  });
});

// Bop pages are noindex, so a sitemap entry would ask search engines to fetch a page they are told not to index.
describe("sitemap.xml", () => {
  it("lists boppin.de's indexed pages, and no bop page, as a Sitemaps protocol urlset", async () => {
    const response = await fetchStaticFile("/sitemap.xml");
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("application/xml; charset=utf-8");
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=86400");
    expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(await response.text()).toBe(
      '<?xml version="1.0" encoding="UTF-8"?>\n' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
        "  <url><loc>https://boppin.de/</loc></url>\n" +
        "  <url><loc>https://boppin.de/privacy</loc></url>\n" +
        "  <url><loc>https://boppin.de/support</loc></url>\n" +
        "</urlset>\n",
    );
  });
});

describe("static file headers", () => {
  it("sets X-Content-Type-Options: nosniff on every static asset", async () => {
    for (const path of ["/.well-known/apple-app-site-association", "/.well-known/assetlinks.json"]) {
      const response = await fetchStaticFile(path);
      expect(response.status, path).toBe(200);
      expect(response.headers.get("X-Content-Type-Options"), path).toBe("nosniff");
    }
  });
});
