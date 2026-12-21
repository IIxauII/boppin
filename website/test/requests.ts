import { inAskedFormat } from "../src/components/layout";
import { readerFrom, type Reader } from "../src/rules/reader";

export const ORIGIN = "https://boppin.test";
export const PREVIEW_BOT = "WhatsApp/2.23.20.0 A";

export interface Visit {
  readonly headers?: Readonly<Record<string, string>>;
  readonly country?: string | null | undefined;
}

export function readerOf({ headers = {}, country }: Visit = {}): Reader {
  const sent = new Headers(headers);
  return readerFrom((name) => sent.get(name), country);
}

export const savedIn = (cookie: string | null): Visit => ({ headers: cookie === null ? {} : { Cookie: cookie } });

export function askedInMarkdown(page: Response): Promise<string> {
  return inAskedFormat(page, { accept: "text/markdown", origin: ORIGIN }).text();
}
