import { createRouter } from "./router";
export { BopsObject } from "./bop-object";
export { LookSteps } from "./look-steps-entrypoint";
import { Line as LineObject } from "./line";
import { log, logError } from "./lib/log";
import { base, fetcher, routerOptions } from "./isolate";
import { lookParts } from "./look-parts";
import { bindingSteps } from "./look-steps";
import { warmUp } from "./warmup";

// A warm-up that stops warming fails silently otherwise: the Worker still starts.
if (!warmUp()) logError({ event: "warmup_failed" });

/** The class the LINES binding names: its calls go through the isolate's watched fetcher, like every other call. */
export class Line extends LineObject {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env, () => ({ log, fetcher }));
  }
}

function looksFor(env: Env) {
  return lookParts(env, base).forRequest(bindingSteps(env.STEPS, log));
}

const router = createRouter(routerOptions(looksFor));

export default {
  fetch: (request, env, ctx) => router.fetch(request, env, ctx),
} satisfies ExportedHandler<Env>;
