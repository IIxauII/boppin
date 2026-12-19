import { describe, expect, it } from "vitest";
import type { GenericSchema } from "valibot";
import { expectExact, expectReadable, schemaOf } from "./answer-schemas";
import type { SavedAnswer, SavedMessage } from "./saved-answers";

type AnswerFile = SavedAnswer | SavedMessage | { readonly request: string; readonly dropsConnection: true };

const SAVED = import.meta.glob<AnswerFile>("../../libs/*/answers/saved/**/*.json", { eager: true, import: "default" });
const BY_HAND = import.meta.glob<AnswerFile>("../../libs/*/answers/by-hand/**/*.json", {
  eager: true,
  import: "default",
});

const SOCKET_OPENED = 101;

interface ReadFile {
  readonly path: string;
  readonly schema: GenericSchema | null;
  readonly answer: unknown;
}

function read(path: string, file: AnswerFile): ReadFile {
  const pathname = file.request.split(" ")[1]!;
  if ("message" in file) return { path, schema: schemaOf(pathname, SOCKET_OPENED), answer: file.message };
  if ("body" in file) return { path, schema: schemaOf(pathname, file.status), answer: file.body };
  return { path, schema: null, answer: null };
}

const readAll = (files: Readonly<Record<string, AnswerFile>>): readonly ReadFile[] =>
  Object.keys(files).map((path) => read(path.replace("../../libs/", ""), files[path]!));

const hasSchema = (file: ReadFile) => file.schema !== null;

const withoutSchema = (files: readonly ReadFile[]) => files.filter((file) => !hasSchema(file)).map(({ path }) => path);

describe("a saved answer", () => {
  const files = readAll(SAVED);

  it.each(files.filter((file) => hasSchema(file)))("$path is exactly what its schema reads", (file: ReadFile) => {
    expectExact(file.schema!, file.answer, file.path);
  });

  it("has a schema, but for those of boppin.de's own paste endpoint", () => {
    expect(withoutSchema(files)).toEqual([
      "paste/answers/saved/v1/paste/music-app-not-answering.json",
      "paste/answers/saved/v1/paste/unknown-site.json",
    ]);
  });
});

describe("a hand-written answer", () => {
  const files = readAll(BY_HAND);

  it.each(files.filter((file) => hasSchema(file)))("$path can be read by its schema", (file: ReadFile) => {
    expectReadable(file.schema!, file.answer, file.path);
  });

  it("has a schema, but for the connection closed with no answer", () => {
    expect(withoutSchema(files)).toEqual(["bop/answers/by-hand/v1/bops/read/no-answer.json"]);
  });
});
