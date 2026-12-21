import type { Answer } from "../rules/wait-rules";

type PostAnswer = { readonly bop: true; readonly to: string } | Exclude<Answer, { readonly bop: true }>;

function readAnswer(answer: unknown): PostAnswer {
  if (typeof answer === "object" && answer !== null) {
    if ("to" in answer && typeof answer.to === "string" && /^\/[^/\\]/u.test(answer.to)) {
      return { bop: true, to: answer.to };
    }
    if ("error" in answer && typeof answer.error === "string") {
      return { refused: answer.error, canRetry: "canRetry" in answer && answer.canRetry === true };
    }
  }
  // Try again shows alone here, where the boppin apps say that a music service isn't answering: on purpose.
  return { noAnswer: true };
}

export async function postPaste(to: string, url: string, signal: AbortSignal): Promise<PostAnswer> {
  try {
    const response = await fetch(to, {
      method: "POST",
      body: new URLSearchParams({ url }),
      headers: { Accept: "application/json" },
      signal,
    });
    return readAnswer(await response.json());
  } catch {
    return { noAnswer: true };
  }
}
