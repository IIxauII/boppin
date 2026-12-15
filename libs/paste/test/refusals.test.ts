import { expect, it } from "vitest";
import texts from "@boppin/texts/en.json";
import { REFUSAL_CODES } from "../src/refusals";

// The boppin apps' own code for a call that got no answer, which the Worker never answers.
const APPS_OWN = ["noConnection"];

it("has a text marked as a refusal for each refusal code, and a code for each text marked as one", () => {
  const marked = Object.entries(texts).flatMap(([key, entry]) => ("refusal" in entry && entry.refusal ? [key] : []));
  expect(marked.filter((key) => !APPS_OWN.includes(key)).sort()).toEqual([...REFUSAL_CODES].sort());
});
