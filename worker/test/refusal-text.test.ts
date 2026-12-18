import { describe, expect, it } from "vitest";
import { REFUSAL_CODES, type RefusalCode, SOURCE_MUSIC_APP_IDS } from "@boppin/paste";
import refusalSentences from "@boppin/paste/cases/refusal-sentences.json";
import { refusalText } from "../src/refusal-text";
import { forWorker, oneOf, refusalOf } from "./helpers";

interface SentenceCase {
  readonly builds: readonly string[];
  readonly code: string;
  readonly values: Readonly<Record<string, string>>;
  readonly pasteInstead: {
    readonly kind: string;
    readonly musicApps: readonly { readonly id: string; readonly name: string }[];
  } | null;
  readonly en: string;
  readonly de: string;
}

const cases = forWorker(refusalSentences.cases as SentenceCase[]);

const said = ({ code, pasteInstead }: SentenceCase) =>
  pasteInstead === null
    ? code
    : `${code}, ${pasteInstead.kind} naming ${pasteInstead.musicApps.map(({ name }) => name).join(", ")}`;

const pasteInsteadOf = (pasteInstead: SentenceCase["pasteInstead"]) => ({
  kind: pasteInstead?.kind ?? null,
  sourceMusicApps: (pasteInstead?.musicApps ?? []).map(({ id }) => ({ id: oneOf(SOURCE_MUSIC_APP_IDS, id) })),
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
  it("is so only when a music app or the Song search didn't answer, or a Visitor limit was reached", () => {
    expect(REFUSAL_CODES.filter((code: RefusalCode) => refusalOf(code).tryAgain)).toEqual([
      "musicAppNotAnswering",
      "lookFailed",
      "pasteLimit",
      "songSearchLimit",
      "songSearchDown",
    ]);
  });
});
