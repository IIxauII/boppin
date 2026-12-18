import { describe, expect, it } from "vitest";
import { REFUSAL_CODES, type RefusalCode, type SourceMusicAppId } from "@boppin/paste";
import refusalSentences from "@boppin/paste/cases/refusal-sentences.json";
import { refusalText } from "../src/refusal-text";
import { forWorker, refusalOf } from "./helpers";

interface SentenceCase {
  builds: string[];
  code: string;
  values: Partial<Record<string, string>>;
  pasteInstead: { kind: string; musicApps: { id: string; name: string }[] } | null;
  en: string;
  de: string;
}

const cases = forWorker(refusalSentences.cases as SentenceCase[]);

const said = ({ code, pasteInstead }: SentenceCase) =>
  pasteInstead === null
    ? code
    : `${code}, ${pasteInstead.kind} naming ${pasteInstead.musicApps.map(({ name }) => name).join(", ")}`;

const pasteInsteadOf = (pasteInstead: SentenceCase["pasteInstead"]) => ({
  kind: pasteInstead?.kind ?? null,
  sourceMusicApps: (pasteInstead?.musicApps ?? []).map(({ id }) => ({ id: id as SourceMusicAppId })),
});

describe(`the refusal sentences (libs/paste/cases/refusal-sentences.json): ${refusalSentences.rule}`, () => {
  it("has a case for every Refusal code", () => {
    expect([...new Set(cases.map(({ code }) => code))].toSorted()).toEqual([...REFUSAL_CODES].toSorted());
  });

  it.each(cases.map((one) => [said(one), one] as const))("%s", (_, { code, values, pasteInstead, en, de }) => {
    const refused = refusalOf(code, values);
    const { kind, sourceMusicApps } = pasteInsteadOf(pasteInstead);
    expect({
      pasteInstead: refused.pasteInstead,
      en: refusalText(refused, "en", sourceMusicApps),
      de: refusalText(refused, "de", sourceMusicApps),
    }).toEqual({
      pasteInstead: kind,
      en,
      de,
    });
  });
});

describe("whether trying again can help", () => {
  it("is so only when a music app or the Song search didn't answer, or the Visitor limit was reached", () => {
    expect(REFUSAL_CODES.filter((code: RefusalCode) => refusalOf(code).tryAgain)).toEqual([
      "musicAppNotAnswering",
      "lookFailed",
      "songSearchLimit",
      "songSearchDown",
    ]);
  });
});
