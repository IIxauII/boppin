import { landingRoute } from "../src/pages/landing-route";
import { answered, ORIGIN, readerOf, type Visit } from "./requests";
import { SWITCHED_ON } from "./source-music-apps";

export function landing(path = "/", visit: Visit = {}, sourceMusicApps = SWITCHED_ON) {
  return landingRoute(new URL(path, ORIGIN), readerOf(visit), sourceMusicApps);
}

export const landingPage = (...visited: Readonly<Parameters<typeof landing>>): Response =>
  answered(landing(...visited));
