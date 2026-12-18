/**
 * Every request to a music app goes through `ask`, which hands back one classified answer; what an answer
 * means is each music app module's own rule. `readAll`, `readUntil` and `retryAfterSeconds` are exported
 * for their own tests only.
 */
import { anyCase } from "@boppin/paste";
import type { Fetcher } from "../types";
import { AnsweredError, asError } from "./errors";

export const USER_AGENT = "boppin/1.0 (+https://boppin.de)";
export const TIMEOUT_MS = 6000;
const JSON_LIMIT_BYTES = 256 * 1024;

interface ReadUntil {
  readonly until: string;
  readonly after?: string;
  readonly maxBytes: number;
}

export type Read =
  | "json"
  /** Reaching `maxBytes` before `until` is not a failure. With `after`, the read stops at the first `until` that follows it. */
  | ReadUntil
  /** A body over `maxBytes` answers null, not a failure. */
  | { readonly maxBytes: number }
  /** For a request whose redirect is the answer that matters. */
  | "none";

export interface AskOptions<R extends Read = Read> {
  readonly label: string;
  readonly read: R;
  readonly headers?: Readonly<Record<string, string>>;
  readonly refuses?: readonly number[];
  /** For a music app that says only in a refusal's body why it refused. Over `maxBytes`, the body is null. */
  readonly readRefusal?: { readonly maxBytes: number };
  readonly redirect?: "manual";
  readonly form?: Readonly<Record<string, string>>;
  readonly json?: unknown;
}

/**
 * When `ask` resolves, the body has been read or cancelled: nothing is left to read or release.
 * Every kind but `answered` carries an `error` ready to throw. Kinds may be added later, so callers
 * test for the kinds they handle and treat the rest as one.
 */
export type Answer<T> =
  | { readonly kind: "answered"; readonly body: T }
  | {
      readonly kind: "refused";
      readonly status: number;
      readonly retryAfterSeconds: number;
      readonly body: string | null;
      readonly error: Error;
    }
  /** `location` is the header as sent, not yet resolved against the request URL. A 3xx without a Location is `failed`. */
  | { readonly kind: "redirected"; readonly status: number; readonly location: string; readonly error: Error }
  | { readonly kind: "missing"; readonly status: 404; readonly error: Error }
  /** `status` is null when the request itself rejected (the timeout, a network error). */
  | { readonly kind: "failed"; readonly status: number | null; readonly error: Error };

/**
 * Never rejects, and calls `fetcher` exactly once: no retry, so the Look's counting fetcher counts
 * one call per `ask`. The timeout runs from the request until the body is read.
 */
export function ask(fetcher: Fetcher, url: string, options: AskOptions<"json">): Promise<Answer<unknown>>;
export function ask(fetcher: Fetcher, url: string, options: AskOptions<ReadUntil>): Promise<Answer<string>>;
export function ask(
  fetcher: Fetcher,
  url: string,
  options: AskOptions<{ readonly maxBytes: number }>,
): Promise<Answer<string | null>>;
export function ask(fetcher: Fetcher, url: string, options: AskOptions<"none">): Promise<Answer<null>>;
export async function ask(fetcher: Fetcher, url: string, options: AskOptions): Promise<Answer<unknown>> {
  let response: Response;
  try {
    response = await fetcher(url, requestInit(options));
  } catch (error) {
    return { kind: "failed", status: null, error: asError(error) };
  }
  try {
    return await classified(response, options);
  } catch (error) {
    return { kind: "failed", status: response.status, error: asError(error) };
  } finally {
    // A read leaves the stream locked to its reader, and cancelling a locked stream throws.
    if (!response.bodyUsed) await response.body?.cancel().catch(() => {});
  }
}

function requestInit(options: AskOptions): RequestInit {
  const headers = requestHeaders(options.headers);
  const init: RequestInit = { headers, signal: AbortSignal.timeout(TIMEOUT_MS) };
  if (options.redirect !== undefined) init.redirect = options.redirect;
  if (options.form !== undefined) {
    init.method = "POST";
    init.body = new URLSearchParams(options.form).toString();
    headers.set("Content-Type", "application/x-www-form-urlencoded");
  }
  if (options.json !== undefined) {
    init.method = "POST";
    init.body = JSON.stringify(options.json);
    headers.set("Content-Type", "application/json");
  }
  return init;
}

async function classified(response: Response, options: AskOptions): Promise<Answer<unknown>> {
  const { label, redirect } = options;
  const { status } = response;
  if (options.refuses?.includes(status) === true) {
    // A body that can't be read doesn't make the refusal a failure: the status said what matters.
    const body =
      options.readRefusal === undefined
        ? null
        : await readAll(response, options.readRefusal.maxBytes).catch(() => null);
    return {
      kind: "refused",
      status,
      retryAfterSeconds: retryAfterSeconds(response),
      body,
      error: answeredError(label, status),
    };
  }
  const location = response.headers.get("Location");
  if (redirect === "manual" && status >= 300 && status < 400 && location !== null) {
    return { kind: "redirected", status, location, error: answeredError(label, status) };
  }
  if (status === 404) return { kind: "missing", status: 404, error: answeredError(label, 404) };
  if (!response.ok) return { kind: "failed", status, error: answeredError(label, status) };
  return { kind: "answered", body: await bodyRead(response, options) };
}

async function bodyRead(response: Response, { label, read }: AskOptions): Promise<unknown> {
  if (read === "json") {
    const text = await readAll(response, JSON_LIMIT_BYTES);
    if (text === null) throw new Error(`${label} answered more than ${JSON_LIMIT_BYTES} bytes`);
    return JSON.parse(text) as unknown;
  }
  if (read === "none") return null;
  if ("until" in read) return readUntil(response, read.until, read.maxBytes, read.after);
  return readAll(response, read.maxBytes);
}

function answeredError(label: string, status: number): Error {
  return new AnsweredError(label, status);
}

function requestHeaders(init: Readonly<Record<string, string>> | undefined): Headers {
  const headers = new Headers(init);
  if (!headers.has("User-Agent")) headers.set("User-Agent", USER_AGENT);
  return headers;
}

/** A response's body, as the bytes it always holds: the runtime's types leave a stream's chunks open. */
export function bodyOf(response: Response): ReadableStream<Uint8Array> | null {
  return response.body;
}

/** Track pages are hundreds of kilobytes but carry what we need in `<head>`, a few chunks in. */
export async function readUntil(response: Response, until: string, maxBytes: number, after?: string): Promise<string> {
  const body = bodyOf(response);
  if (body === null) return "";
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  let untilFrom: number | null = after === undefined ? 0 : null;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      text += decoder.decode(value, { stream: true });
      // A marker can straddle two chunks, so look back over the seam.
      const seam = text.length - value.byteLength;
      if (untilFrom === null && after !== undefined) {
        const start = text.indexOf(after, Math.max(0, seam - after.length));
        if (start !== -1) untilFrom = start + after.length;
      }
      if (untilFrom !== null) {
        const end = text.indexOf(until, Math.max(untilFrom, seam - until.length));
        if (end !== -1) return text.slice(0, end + until.length);
      }
      if (bytes >= maxBytes) break;
    }
    return text + decoder.decode();
  } finally {
    await reader.cancel().catch(() => {});
  }
}

export async function readSmall(body: ReadableStream<Uint8Array> | null, maxBytes: number): Promise<string | null> {
  if (body === null) return "";
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let text = "";
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    bytes += value.byteLength;
    if (bytes > maxBytes) {
      await reader.cancel().catch(() => {});
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

/**
 * A body that doesn't declare its length is read in full before the check, which then counts UTF-16
 * code units: fine for pages from the music apps themselves, where the trade is worth it. This
 * deliberately uses the runtime's `text()`: decoding a 700 kB page chunk by chunk in JavaScript
 * measured 10 to 40 ms of CPU on Workers, `text()` 3 to 5 ms.
 */
export async function readAll(response: Response, maxBytes: number): Promise<string | null> {
  const declared = Number(response.headers.get("Content-Length") ?? "0");
  if (declared > maxBytes) {
    await response.body?.cancel();
    return null;
  }
  const text = await response.text();
  return text.length > maxBytes ? null : text;
}

export function retryAfterSeconds(response: Response, fallback = 60): number {
  const value = Number(response.headers.get("Retry-After"));
  return Number.isFinite(value) && value > 0 ? Math.min(value, 600) : fallback;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

export function decodeEntities(text: string): string {
  return text.replaceAll(/&(#[Xx][0-9A-Fa-f]+|#\d+|[A-Za-z]+);/gu, (whole, body: string) => {
    if (body[0] === "#") {
      const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : Number(body.slice(1));
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES[body.toLowerCase()] ?? whole;
  });
}

export function metaContent(html: string, key: string): string | null {
  const escaped = key.replaceAll(/[.*+?^${}()|[\]\\]/gu, "\\$&");
  const tag = anyCase(new RegExp(`<meta\\s[^>]*(?:property|name)=["']${escaped}["'][^>]*>`, "u")).exec(html)?.[0];
  if (tag === undefined) return null;
  const content = anyCase(/\scontent=(?:"([^"]*)"|'([^']*)')/u).exec(tag);
  if (content === null) return null;
  return decodeEntities(content[1] ?? content[2] ?? "");
}

export function isoDurationMs(value?: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/u.exec(value);
  if (match === null || (match[1] === undefined && match[2] === undefined && match[3] === undefined)) return null;
  return Math.round((Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0)) * 1000);
}
