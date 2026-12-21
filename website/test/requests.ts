import type { PageOptions } from "../src/components/layout";
import { pageRenderer, type Asked } from "../src/components/page-renderer";
import { readerFrom, type Reader } from "../src/rules/reader";
import type { WithoutPage } from "../src/rules/redirect";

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

export const asked = (accept: string | null, origin = ORIGIN): Asked => ({
  accept,
  origin,
  markdownFailed: (error) => {
    throw error;
  },
});

export const answered = (page: PageOptions | WithoutPage, accept: string | null = null): Response =>
  pageRenderer(asked(accept))(page);

export const askedInMarkdown = (page: PageOptions | WithoutPage): Promise<string> =>
  answered(page, "text/markdown").text();
