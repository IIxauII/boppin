import { createRouter } from "./web/router";
export { BopsObject } from "./bops/bop-object";
export { LookSteps } from "./look-steps-entrypoint";
import { Line as LineObject } from "./lines/line";
import { log, logError } from "./lib/log";
import { base, fetcher, routerOptions } from "./isolate";
import { lookParts } from "./looks/look-parts";
import { bindingSteps } from "./look-steps/look-steps";
import { warmUp } from "./warmup";

if (!warmUp()) logError({ event: "warmup_failed" });

export class Line extends LineObject {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env, () => ({ parts: lookParts(env, base), fetcher, log }));
  }
}

function looksFor(env: Env) {
  return lookParts(env, base).forRequest(bindingSteps(env.STEPS, log));
}

const router = createRouter(routerOptions(looksFor));

export default {
  fetch: (request, env, ctx) => router.fetch(request, env, ctx),
} satisfies ExportedHandler<Env>;
