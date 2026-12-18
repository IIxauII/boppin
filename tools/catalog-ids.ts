// Not read from the Catalog itself: it imports without file extensions, which Node can't load.
import saved from "../libs/catalog/answers/saved/v1/music-apps/DE.json" with { type: "json" };

export const CATALOG_IDS: readonly string[] = saved.body.musicApps.map(
  (musicApp: { readonly id: string }) => musicApp.id,
);
