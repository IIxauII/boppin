import { describe, expect, it } from "vitest";
import { REFUSAL_CODES, Refusal, type RefusalCode, type RefusalFacts, type SourceMusicAppId } from "@boppin/paste";
import refusalSentences from "@boppin/paste/cases/refusal-sentences.json";
import { refusalText } from "../src/refusal-text";

interface SentenceCase {
  builds: string[];
  code: string;
  values: Partial<Record<string, string>>;
  pasteInstead: { kind: string; musicApps: { id: string; name: string }[] } | null;
  en: string;
  de: string;
}

const cases = (refusalSentences.cases as SentenceCase[]).filter(({ builds }) => builds.includes("worker"));

function refusal(code: string, values: Partial<Record<string, string>> = {}): Refusal {
  return new Refusal({ code, values } as RefusalFacts);
}

describe(refusalSentences.rule, () => {
  it("has a case for every Refusal code", () => {
    expect([...new Set(cases.map(({ code }) => code))].sort()).toEqual([...REFUSAL_CODES].sort());
  });

  it.each(cases.map((one) => [`${one.code}${one.pasteInstead === null ? "" : `, ${one.pasteInstead.kind} naming ${one.pasteInstead.musicApps.map(({ name }) => name).join(", ")}`}`, one] as const))(
    "%s",
    (_, { code, values, pasteInstead, en, de }) => {
      const refused = refusal(code, values);
      const sourceMusicApps = (pasteInstead?.musicApps ?? []).map(({ id }) => ({ id: id as SourceMusicAppId }));
      expect({ pasteInstead: refused.pasteInstead, en: refusalText(refused, "en", sourceMusicApps), de: refusalText(refused, "de", sourceMusicApps) }).toEqual({
        pasteInstead: pasteInstead?.kind ?? null,
        en,
        de,
      });
    },
  );
});

describe("whether trying again can help", () => {
  it("is so only when a music app or the Song search didn't answer, or the Visitor limit was reached", () => {
    expect(REFUSAL_CODES.filter((code: RefusalCode) => refusal(code).tryAgain)).toEqual(["musicAppNotAnswering", "lookFailed", "songSearchLimit", "songSearchDown"]);
  });
});
