import { BOPS_ENDPOINT } from "../rules/endpoints";
import { readBop } from "../rules/read-answers";
import type { Answer } from "../rules/wait-rules";
import { postText } from "./post-text";
import { refusalSays } from "./refusal-says";

type PostAnswer = { readonly bop: true; readonly id: string } | Exclude<Answer, { readonly bop: true }>;

export async function postPaste(text: string, signal: AbortSignal): Promise<PostAnswer> {
  const body = await postText(BOPS_ENDPOINT, text, signal);
  if (body === null) return { noAnswer: true };
  const read = readBop(body);
  return "bop" in read
    ? { bop: true, id: read.bop.id }
    : { refused: refusalSays(read.refusal), canRetry: read.refusal.canRetry };
}
