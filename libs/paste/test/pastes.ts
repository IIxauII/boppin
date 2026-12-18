import { parseLink, Refusal } from "../src";

export const SPOTIFY_ID = "4uLU6hMCjMI75M1A2tKUQC";

export function errorOf(input: string): Refusal {
  try {
    parseLink(input);
  } catch (error) {
    if (error instanceof Refusal) return error;
    throw error;
  }
  throw new Error(`expected "${input}" to be rejected`);
}
