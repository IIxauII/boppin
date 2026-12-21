import { SUGGESTIONS_ENDPOINT } from "../rules/endpoints";
import { readSuggestions, type ReadSuggestions } from "../rules/read-answers";
import { postText } from "./post-text";

export async function askForSongs(words: string, signal: AbortSignal): Promise<ReadSuggestions> {
  const body = await postText(SUGGESTIONS_ENDPOINT, words, signal);
  return body === null ? { answer: "no answer", songs: [] } : readSuggestions(body);
}
