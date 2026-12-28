import { TEXT_REQUEST } from "@boppin/paste";
import * as v from "valibot";
import { readSmall } from "../../http/http";

const TEXT_BODY = v.pipe(v.string(), v.parseJson(), TEXT_REQUEST);
const MAX_BODY_BYTES = 16 * 1024;

/** Never says why a body can't be read, as the issues quote it and it may hold the typed words. */
export async function bodyText(body: ReadableStream<Uint8Array> | null): Promise<string | null> {
  const text = await readSmall(body, MAX_BODY_BYTES);
  if (text === null) return null;
  const read = v.safeParse(TEXT_BODY, text);
  return read.success ? read.output.text : "";
}
