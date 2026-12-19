import { env } from "cloudflare:workers";
import { ORIGIN } from "./router-setup";

export function fetchStaticFile(path: string): Promise<Response> {
  return env.TEST_ASSETS.fetch(`${ORIGIN}${path}`, { redirect: "manual" });
}
