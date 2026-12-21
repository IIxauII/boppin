import { SOURCE_MUSIC_APP_IDS } from "@boppin/paste";
import type { SourceMusicAppsOnPage } from "../src/pages/landing";

export const SOURCE_MUSIC_APPS: SourceMusicAppsOnPage = SOURCE_MUSIC_APP_IDS.map((id) => ({ id }));

export const SWITCHED_ON: SourceMusicAppsOnPage = SOURCE_MUSIC_APPS.filter(
  ({ id }) => id !== "tidal" && id !== "youtube",
);
