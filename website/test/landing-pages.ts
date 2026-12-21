import { landingRoute, pasteFailedPage } from "../src/pages/landing-route";
import { ORIGIN, requestTo, type Visit } from "./requests";
import { SWITCHED_ON } from "./source-music-apps";

export const REFUSED = { de: "boppin kennt diese Website nicht.", en: "boppin doesn't know that site." };

export function landingPage(path = "/", visit: Visit = {}, sourceMusicApps = SWITCHED_ON): Response {
  const request = requestTo(`${ORIGIN}${path}`, visit);
  return landingRoute(request, new URL(request.url), sourceMusicApps);
}

export function refusedPaste(pasted: string, path = "/api/v1/paste", visit: Visit = {}): Response {
  const request = requestTo(`${ORIGIN}${path}`, visit);
  return pasteFailedPage(request, new URL(request.url), {
    pasted,
    message: (language) => REFUSED[language],
    status: 422,
    sourceMusicApps: SWITCHED_ON,
  });
}
