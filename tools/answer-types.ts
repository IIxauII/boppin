import { BOP_ANSWER, BOPPIN_APP_LIVE_MESSAGE } from "@boppin/bop";
import { MUSIC_APPS_ANSWER, NAMED_MUSIC_APP } from "@boppin/catalog";
import { REFUSAL_ANSWER, SUGGESTIONS_ANSWER } from "@boppin/paste";
import { toJsonSchemaDefs } from "@valibot/to-json-schema";
import { InputData, JSONSchemaInput, type LanguageName, type Options, quicktype } from "quicktype-core";

const WRITTEN_BY =
  "// Written by `mise run //tools:answer-types` from libs/<subject>/src/answers.ts: a change goes there.\n";

const BOP = BOP_ANSWER.entries.bop;
const REFUSAL = REFUSAL_ANSWER.entries.refusal;
const [LINKS_MESSAGE, DONE_MESSAGE] = BOPPIN_APP_LIVE_MESSAGE.options;

// `Sent`, as both boppin apps have a `Bop`, a `Refusal` and a `LiveLink` of their own.
const TYPES = {
  SentBopAnswer: BOP_ANSWER,
  SentBop: BOP,
  SentMusicAppLink: BOP.entries.musicApps.item,
  SentLiveLinksMessage: BOPPIN_APP_LIVE_MESSAGE,
  SentLiveLink: LINKS_MESSAGE.entries.links.item,
  SentMusicAppsAnswer: MUSIC_APPS_ANSWER,
  SentMusicApp: NAMED_MUSIC_APP,
  SentSuggestionsAnswer: SUGGESTIONS_ANSWER,
  SentSuggestion: SUGGESTIONS_ANSWER.entries.songs.item,
  SentRefusalAnswer: REFUSAL_ANSWER,
  SentRefusal: REFUSAL,
  SentPasteInstead: REFUSAL.entries.pasteInstead.wrapped,
};

// quicktype makes one type of a message's two shapes, so the two `type`s become one enum, which only a title names.
const titled = ({ valibotSchema, jsonSchema }: { readonly valibotSchema: unknown; readonly jsonSchema: object }) =>
  valibotSchema === LINKS_MESSAGE.entries.type || valibotSchema === DONE_MESSAGE.entries.type
    ? { ...jsonSchema, title: "SentLiveLinksMessageType" }
    : undefined;

const DEFS = toJsonSchemaDefs(TYPES, { typeMode: "input", ignoreActions: ["readonly"], overrideSchema: titled });
const SCHEMA = JSON.stringify({ $defs: DEFS });

const canBeNull = (schema: unknown): boolean =>
  typeof schema === "object" &&
  schema !== null &&
  "anyOf" in schema &&
  Array.isArray(schema.anyOf) &&
  schema.anyOf.some((one: unknown) => JSON.stringify(one) === '{"type":"null"}');

interface Def {
  readonly properties?: Readonly<Record<string, unknown>> | undefined;
  readonly required?: readonly string[] | undefined;
}

const REQUIRED_BUT_NULLABLE = Object.values(DEFS).flatMap(({ properties = {}, required = [] }: Def) =>
  required.filter((name) => canBeNull(properties[name])),
);

// quicktype writes a field that may be null like one that may be missing, which would read without it.
const requiring = (types: string, optional: (name: string) => RegExp, required: string): string =>
  REQUIRED_BUT_NULLABLE.reduce((written, name) => {
    const strict = written.replace(optional(name), required);
    if (strict === written) throw new Error(`No ${name} to make required: quicktype writes it differently now`);
    return strict;
  }, types);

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
  const types = lines.slice(lines.indexOf(firstLine)).join("\n");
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
    (name) => new RegExp(`let (${name}: .+\\?)$`, "mu"),
    "@SentNullable var $1",
  ).replaceAll("Codable {", "Decodable {");
  const kotlin = requiring(
    await typesIn("kotlin", { framework: "kotlinx", package: "de.boppin" }, "package de.boppin"),
    (name) => new RegExp(`(val ${name}: .+\\?) = null`, "u"),
    "$1",
  );
  return new Map([
    ["ios/BoppinKit/Sources/BoppinKit/SentAnswers.swift", `${WRITTEN_BY}// swift-format-ignore-file\n\n${swift}`],
    // Kotlin's JSON takes "5" for 5 and "true" for true, unless a serializer of the app's own reads them.
    [
      "android/app/src/main/kotlin/de/boppin/SentAnswers.kt",
      `${WRITTEN_BY}@file:UseSerializers(SentLong::class, SentBoolean::class)\n\n${kotlin}`,
    ],
  ]);
}
