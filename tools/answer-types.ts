import { BOP_ANSWER, LIVE_MESSAGE } from "@boppin/bop";
import { MUSIC_APPS_ANSWER, NAMED_MUSIC_APP } from "@boppin/catalog";
import { REFUSAL_ANSWER, SUGGESTIONS_ANSWER } from "@boppin/paste";
import { toJsonSchemaDefs } from "@valibot/to-json-schema";
import { InputData, JSONSchemaInput, type LanguageName, type Options, quicktype } from "quicktype-core";

const WRITTEN_BY =
  "// Written by `mise run //tools:answer-types` from libs/<subject>/src/answers.ts: a change goes there.\n";

const BOP = BOP_ANSWER.entries.bop;
const REFUSAL = REFUSAL_ANSWER.entries.refusal;
const [LINKS_MESSAGE, DONE_MESSAGE] = LIVE_MESSAGE.options;

// `Sent`, as both boppin apps have a `Bop`, a `Refusal` and a `LiveLink` of their own.
const TYPES = {
  SentBopAnswer: BOP_ANSWER,
  SentBop: BOP,
  SentMusicAppLink: BOP.entries.musicApps.item,
  // One type each: quicktype would merge a message's two shapes into one whose links may be missing.
  SentLiveLinksMessage: LINKS_MESSAGE,
  SentLiveLinksDone: DONE_MESSAGE,
  SentLiveLink: LINKS_MESSAGE.entries.links.item,
  SentMusicAppsAnswer: MUSIC_APPS_ANSWER,
  SentMusicApp: NAMED_MUSIC_APP,
  SentSuggestionsAnswer: SUGGESTIONS_ANSWER,
  SentSuggestion: SUGGESTIONS_ANSWER.entries.songs.item,
  SentRefusalAnswer: REFUSAL_ANSWER,
  SentRefusal: REFUSAL,
  SentPasteInstead: REFUSAL.entries.pasteInstead.wrapped,
};

const TITLES = new Map<unknown, string>([
  [LINKS_MESSAGE.entries.type, "SentLiveLinksMessageType"],
  [DONE_MESSAGE.entries.type, "SentLiveLinksDoneType"],
]);

const titled = ({ valibotSchema, jsonSchema }: { readonly valibotSchema: unknown; readonly jsonSchema: object }) => {
  const title = TITLES.get(valibotSchema);
  return title === undefined ? undefined : { ...jsonSchema, title };
};

const DEFS = toJsonSchemaDefs(TYPES, { typeMode: "input", ignoreActions: ["readonly"], overrideSchema: titled });
const SCHEMA = JSON.stringify({ $defs: DEFS });

const canBeNull = (schema: unknown): boolean =>
  typeof schema === "object" &&
  schema !== null &&
  "anyOf" in schema &&
  Array.isArray(schema.anyOf) &&
  schema.anyOf.some((one: unknown) => JSON.stringify(one) === '{"type":"null"}');

interface Field {
  readonly type: string;
  readonly name: string;
}

interface Def {
  readonly properties?: Readonly<Record<string, unknown>> | undefined;
  readonly required?: readonly string[] | undefined;
}

const requiredButNullable = ({ properties = {}, required = [] }: Def): string[] =>
  required.filter((name) => canBeNull(properties[name]));

const REQUIRED_BUT_NULLABLE = Object.entries(DEFS).flatMap(([type, def]: readonly [string, Def]): Field[] =>
  requiredButNullable(def).map((name) => ({ type, name })),
);

// quicktype writes a field that may be null like one that may be missing, which would read without it.
const requiring = (types: string, optional: (name: string) => string, required: string): string =>
  REQUIRED_BUT_NULLABLE.reduce((written, { type, name }: Field) => {
    const strict = written.replace(new RegExp(`((?:struct|class) ${type}\\b[^}]*?)${optional(name)}`, "u"), required);
    if (strict === written) throw new Error(`No ${type}.${name} to make required: quicktype writes it differently now`);
    return strict;
  }, types);

export function fromFirstLine(lines: readonly string[], firstLine: string, lang: string): string {
  const start = lines.indexOf(firstLine);
  if (start === -1) throw new Error(`No ${JSON.stringify(firstLine)} in quicktype's ${lang} output`);
  return lines.slice(start).join("\n");
}

async function typesIn<Lang extends LanguageName>(
  lang: Lang,
  rendererOptions: Options<Lang>["rendererOptions"],
  firstLine: string,
): Promise<string> {
  const schema = new JSONSchemaInput(undefined);
  await schema.addSource({ name: "Sent", uris: ["#/$defs/"], schema: SCHEMA });
  const inputData = new InputData();
  inputData.addInput(schema);
  const { lines } = await quicktype({ inputData, lang, rendererOptions });
  const types = fromFirstLine(lines, firstLine, lang);
  const unnamed = [...types.matchAll(/^(?:struct|data class|enum(?: class)?) (?!class |Sent)(\w+)/gmu)].map(
    ([, name]) => name,
  );
  if (unnamed.length > 0)
    throw new Error(`Name these in TYPES, or they may clash with a boppin app's own: ${unnamed.join(", ")}`);
  return types;
}

export async function answerTypeFiles(): Promise<ReadonlyMap<string, string>> {
  const swift = requiring(
    await typesIn("swift", { initializers: false }, "import Foundation"),
    (name) => `let (${name}: \\S+\\?)`,
    "$1@SentNullable var $2",
  ).replaceAll("Codable {", "Decodable {");
  const kotlin = requiring(
    await typesIn("kotlin", { framework: "kotlinx", package: "de.boppin" }, "package de.boppin"),
    (name) => `(val ${name}: \\S+\\?) = null`,
    "$1$2",
  ).replaceAll(/: Long\b/gu, ": Int");
  return new Map([
    ["ios/BoppinKit/Sources/BoppinKit/SentAnswers.swift", `${WRITTEN_BY}// swift-format-ignore-file\n\n${swift}`],
    [
      "android/app/src/main/kotlin/de/boppin/SentAnswers.kt",
      `${WRITTEN_BY}@file:UseSerializers(SentInt::class, SentBoolean::class)\n\n${kotlin}`,
    ],
  ]);
}
