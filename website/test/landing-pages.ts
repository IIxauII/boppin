import { landingRoute } from "../src/pages/landing-route";
import { ORIGIN, requestTo, type Visit } from "./requests";
import { SWITCHED_ON } from "./source-music-apps";

export function landingPage(path = "/", visit: Visit = {}, sourceMusicApps = SWITCHED_ON): Response {
  const request = requestTo(`${ORIGIN}${path}`, visit);
  return landingRoute(request, new URL(request.url), sourceMusicApps);
}
