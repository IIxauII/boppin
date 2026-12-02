import { SOURCE_MUSIC_APP_IDS } from "@boppin/paste";
import type { SourceMusicAppsOnPage } from "../src/landing";

/** Every source music app, as the Worker hands them to a page when none is switched off. */
export const SOURCE_MUSIC_APPS: SourceMusicAppsOnPage = SOURCE_MUSIC_APP_IDS.map((id) => ({ id }));
