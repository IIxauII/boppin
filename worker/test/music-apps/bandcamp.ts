/** Bandcamp's track pages, for the tests of how boppin reaches it. */

export const PAGE = "https://michellezauner.bandcamp.com/track/be-sweet";

export const SWEDEN = "https://c418.bandcamp.com/track/sweden";

export const jsonLd = (json: string): string =>
  `<html><head><script src="x.js"></script><script type="application/ld+json">${json}</script></head></html>`;
