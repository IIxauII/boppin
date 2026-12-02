import { SOURCE_APP_IDS } from "@boppin/paste";
import type { SourceAppsOnPage } from "../src/landing";

/** Every source app, as the Worker hands them to a page when none is switched off. */
export const SOURCE_APPS: SourceAppsOnPage = SOURCE_APP_IDS.map((id) => ({ id }));
