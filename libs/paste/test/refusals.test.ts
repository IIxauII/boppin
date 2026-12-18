import { expect, it } from "vitest";
import texts from "@boppin/texts/en.json";
import { REFUSAL_CODES } from "../src/refusals";

const MARKED = Object.entries(texts).flatMap(
  ([key, entry]: readonly [string, { readonly text: string; readonly refusal?: boolean }]) =>
    entry.refusal === true ? [key] : [],
);

it("has a text marked as a refusal for each refusal code, and a code for each text marked as one", () => {
  expect(MARKED.toSorted()).toEqual([...REFUSAL_CODES].toSorted());
});
