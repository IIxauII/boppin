import { parseLink, Refusal } from "../src";

/** The refusal a paste of `input` meets. */
export function errorOf(input: string): Refusal {
  try {
    parseLink(input);
  } catch (error) {
    if (error instanceof Refusal) return error;
    throw error;
  }
  throw new Error(`expected "${input}" to be rejected`);
}
