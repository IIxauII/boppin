import { CONTENT_SIGNAL } from "@boppin/website";

// Bop pages are noindex, so a sitemap entry would ask search engines to fetch a page they are told not to index.
const INDEXED_PATHS = ["/", "/privacy", "/support"] as const;

const CACHE = "public, max-age=86400";

export function robotsTxt(origin: string): Response {
  const text = `User-agent: *\nAllow: /\nDisallow: /api/\nContent-Signal: ${CONTENT_SIGNAL}\n\nSitemap: ${origin}/sitemap.xml\n`;
  return new Response(text, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": CACHE,
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/** The Sitemaps protocol lets a sitemap list only URLs on its own host. */
export function sitemapXml(origin: string): Response {
  const urls = INDEXED_PATHS.map((path) => `  <url><loc>${origin}${path}</loc></url>\n`).join("");
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}</urlset>\n`;
  return new Response(xml, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": CACHE,
      "X-Content-Type-Options": "nosniff",
    },
  });
}
