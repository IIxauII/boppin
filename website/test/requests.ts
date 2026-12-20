import { inAskedFormat } from "../src/components/layout";

export const ORIGIN = "https://boppin.test";
export const PREVIEW_BOT = "WhatsApp/2.23.20.0 A";

export interface Visit {
  readonly headers?: Readonly<Record<string, string>>;
  readonly country?: string | null | undefined;
}

export function requestTo(url: string, { headers = {}, country }: Visit = {}): Request {
  const request = new Request(url, { headers });
  // Node's Request drops the `cf` a Worker's request carries.
  Object.defineProperty(request, "cf", { value: { country } });
  return request;
}

export function askedInMarkdown(page: Response, headers: Readonly<Record<string, string>> = {}): Promise<string> {
  return inAskedFormat(requestTo(`${ORIGIN}/`, { headers: { Accept: "text/markdown", ...headers } }), page).text();
}
