import { TEXT_REQUEST } from "@boppin/paste";
import * as v from "valibot";
import { readSmall } from "../../http/http";

const TEXT_BODY = v.pipe(v.string(), v.parseJson(), TEXT_REQUEST);
const MAX_BODY_BYTES = 8 * 1024;

/**
 * Null for a body over the cap, and empty for one that can't be read. Why it can't stays unsaid: the issues quote the
 * body, and it may hold the typed words.
 */
export async function bodyText(body: ReadableStream<Uint8Array> | null): Promise<string | null> {
  const text = await readSmall(body, MAX_BODY_BYTES);
  if (text === null) return null;
  const read = v.safeParse(TEXT_BODY, text);
  return read.success ? read.output.text : "";
}
