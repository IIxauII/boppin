// The Worker's tests keep the saved answer in step with the Catalog (root CLAUDE.md, "Saved answers"); the Catalog
// itself imports without file extensions, which Node can't load.
import saved from "../libs/catalog/answers/saved/v1/music-apps/DE.json" with { type: "json" };

export const CATALOG_IDS: readonly string[] = saved.body.musicApps.map(
  (musicApp: { readonly id: string }) => musicApp.id,
);
