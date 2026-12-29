import { anyCase } from "@boppin/paste";
import type { Fetcher } from "../lib/types";
import { AnsweredError, asError } from "./errors";

export const USER_AGENT = "boppin/1.0 (+https://boppin.de)";
export const TIMEOUT_MS = 6000;
const JSON_LIMIT_BYTES = 256 * 1024;

interface ReadUntil {
  readonly until: string;
  readonly after?: string;
  readonly maxBytes: number;
}

export type Read = "json" | ReadUntil | { readonly maxBytes: number } | "none";

export interface AskOptions<R extends Read = Read> {
  readonly label: string;
  readonly read: R;
  readonly headers?: Readonly<Record<string, string>>;
  readonly refuses?: readonly number[];
  readonly readRefusal?: { readonly maxBytes: number };
  readonly redirect?: "manual";
  readonly form?: Readonly<Record<string, string>>;
  readonly json?: unknown;
}

export type Answer<T> =
  | { readonly kind: "answered"; readonly body: T }
  | {
      readonly kind: "refused";
      readonly status: number;
      readonly retryAfterSeconds: number;
      readonly body: string | null;
      readonly error: Error;
    }
  | { readonly kind: "redirected"; readonly status: number; readonly location: string; readonly error: Error }
  | { readonly kind: "missing"; readonly status: 404; readonly error: Error }
  | { readonly kind: "failed"; readonly status: number | null; readonly error: Error };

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

/** The runtime's types leave a stream's chunks open, but a body's are always bytes. */
export function bodyOf(response: Response): ReadableStream<Uint8Array> | null {
  return response.body;
}

/** Track pages are hundreds of kilobytes, but what boppin needs is in `<head>`, a few chunks in. */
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
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      bytes += value.byteLength;
      if (bytes > maxBytes) return null;
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
}

/**
 * A body of undeclared length is checked only after the read, since decoding a 700 kB page chunk by chunk measured
 * 10 to 40 ms of CPU on Workers, and `text()` 3 to 5 ms.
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

const ENTITIES: ReadonlyMap<string, string> = new Map([
  ["amp", "&"],
  ["lt", "<"],
  ["gt", ">"],
  ["quot", '"'],
  ["apos", "'"],
  ["nbsp", " "],
]);

export function decodeEntities(text: string): string {
  return text.replaceAll(/&(#[Xx][0-9A-Fa-f]+|#\d+|[A-Za-z]+);/gu, (whole, body: string) => {
    if (body[0] === "#") {
      const code = body[1] === "x" || body[1] === "X" ? parseInt(body.slice(2), 16) : Number(body.slice(1));
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : whole;
    }
    return ENTITIES.get(body.toLowerCase()) ?? whole;
  });
}

const META_OPEN = anyCase(/<meta\s/gu);
const META_KEY = anyCase(/\s(?:property|name)=(?:"([^"]*)"|'([^']*)')/gu);
const CONTENT = anyCase(/\scontent=(?:"([^"]*)"|'([^']*)')/u);

function metaTagEnd(html: string, start: number): number {
  let quote = "";
  for (let i = start; i < html.length; i++) {
    const ch = html[i];
    if (quote === "") {
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === ">") return i;
    } else if (ch === quote) {
      quote = "";
    }
  }
  return -1;
}

function hasMetaKey(tag: string, wanted: string): boolean {
  for (const match of tag.matchAll(META_KEY)) {
    if ((match[1] ?? match[2] ?? "").toLowerCase() === wanted) return true;
  }
  return false;
}

export function metaContent(html: string, key: string): string | null {
  const wanted = key.toLowerCase();
  let pos = 0;
  for (;;) {
    META_OPEN.lastIndex = pos;
    const open = META_OPEN.exec(html);
    if (open === null) return null;
    const start = open.index + 5;
    const end = metaTagEnd(html, start);
    if (end === -1) return null;
    const tag = html.slice(start, end);
    if (hasMetaKey(tag, wanted)) {
      const content = CONTENT.exec(tag);
      if (content !== null) return decodeEntities(content[1] ?? content[2] ?? "");
    }
    pos = end + 1;
  }
}

export function isoDurationMs(value?: unknown): number | null {
  if (typeof value !== "string") return null;
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?$/u.exec(value);
  if (match === null || (match[1] === undefined && match[2] === undefined && match[3] === undefined)) return null;
  const ms = Math.round((Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0)) * 1000);
  return Number.isFinite(ms) && ms > 0 ? ms : null;
}
