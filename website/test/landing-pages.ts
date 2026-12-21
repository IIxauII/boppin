import { landingRoute } from "../src/pages/landing-route";
import { ORIGIN, readerOf, type Visit } from "./requests";
import { SWITCHED_ON } from "./source-music-apps";

export function landingPage(path = "/", visit: Visit = {}, sourceMusicApps = SWITCHED_ON): Response {
  return landingRoute(new URL(path, ORIGIN), readerOf(visit), sourceMusicApps);
}
