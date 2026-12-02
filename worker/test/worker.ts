import worker from "../src/index";
import { Line as LineObject } from "../src/line";
import { linesBase } from "./lines";

// By name: with `export *` the pool finds no entrypoint named `LookSteps` for the STEPS binding and does not start.
export { BopsObject, LookSteps } from "../src/index";

export class Line extends LineObject {
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env, () => linesBase(env));
  }
}

export default worker;
