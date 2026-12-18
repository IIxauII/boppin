import { expect, it } from "vitest";
import texts from "@boppin/texts/en.json";
import { REFUSAL_CODES } from "../src/refusals";

const MARKED = Object.entries(texts).flatMap(([key, entry]) => ("refusal" in entry && entry.refusal ? [key] : []));

it("has a text marked as a refusal for each refusal code, and a code for each text marked as one", () => {
  expect([...MARKED].sort()).toEqual([...REFUSAL_CODES].sort());
});
