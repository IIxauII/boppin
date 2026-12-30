import worker from "../src/index";
import { Line as LineObject } from "../src/lines/line";
import { lookParts } from "../src/looks/look-parts";
import { linesBase } from "./lines";

// By name: with `export *` the pool finds no entrypoint named `LookSteps` for the STEPS binding and does not start.
export { LookSteps } from "../src/index";
export { BopsObject } from "./bops";

export class Line extends LineObject {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env, () => {
      const { fetcher, ...base } = linesBase(env);
      return { parts: lookParts(env, base), fetcher, log: base.log };
    });
  }
}

export default worker;
