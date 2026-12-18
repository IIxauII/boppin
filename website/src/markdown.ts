// A page's markdown, for a request that asks for text/markdown ("Markdown for Agents"). The layout
// follows Cloudflare's converter, so an agent gets the same shape from boppin as from a zone that
// has it switched on: YAML frontmatter from the page's meta tags, then the body.

import type { PageOptions } from "./layout";

// Values the frontmatter and the markdown body carry are written by boppin or come from a music
// app; either way they are text, never markup.
const MARKDOWN_SPECIALS = /[\\`*_[\]<>|~&]/gu;
// Text can start a line ("- Intro" with no artist), where these would make it a heading or a list.
const BLOCK_START = /^(?:[#+=-]|\d+(?=[.)]))/u;

export function mdText(text: string): string {
  const escaped = text
    .replaceAll(/\s+/gu, " ")
    .trim()
    .replaceAll(MARKDOWN_SPECIALS, (char) => `\\${char}`);
  return escaped.replace(BLOCK_START, (start) => (/^\d/u.test(start) ? `${start}\\` : `\\${start}`));
}

/** A link destination stays one token: no space, angle bracket or parenthesis to end it early. */
export function mdLink(text: string, url: string): string {
  const destination = url.replaceAll(
    /[\s()<>]/gu,
    (char) => `%${(char.codePointAt(0) ?? 0).toString(16).toUpperCase().padStart(2, "0")}`,
  );
  return `[${mdText(text)}](${destination})`;
}

// A JSON string is a valid YAML double-quoted scalar, so no value can end the frontmatter.
function frontmatter(options: PageOptions): string {
  const meta = options.markdownMeta ?? options;
  const fields: Array<readonly [string, string]> = [
    ["title", meta.title],
    ["description", meta.description],
  ];
  if (options.og !== undefined) fields.push(["image", options.og.image]);
  return `---\n${fields.map(([key, value]) => `${key}: ${JSON.stringify(value)}`).join("\n")}\n---\n\n`;
}

// Read by AI crawlers as permission: search=yes and ai-input=yes let an agent find and quote a
// page; ai-train=yes lets a future model learn that boppin exists (owner decision).
export const CONTENT_SIGNAL = "search=yes, ai-input=yes, ai-train=yes";

export function markdownResponse(options: PageOptions, markdown: string, status: number): Response {
  const text = `${frontmatter(options)}${markdown.trimEnd()}\n`;
  const headers = new Headers();
  headers.set("Content-Type", "text/markdown; charset=utf-8");
  headers.set("Vary", "Accept");
  headers.set("X-Content-Type-Options", "nosniff");
  // The same as the HTML page: a page depends on the reader's cookie.
  headers.set("Cache-Control", "private, no-store");
  headers.set("Content-Signal", CONTENT_SIGNAL);
  // The HTML page says noindex in a meta tag, which markdown has no place for.
  if (options.noindex === true) headers.set("X-Robots-Tag", "noindex");
  // Bytes over four, rounded down: the estimate Cloudflare's converter uses, not a tokenizer's count.
  headers.set("X-Markdown-Tokens", String(Math.floor(new TextEncoder().encode(text).length / 4)));
  return new Response(text, { status, headers });
}

const ENTITIES: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };
const BLOCK_PREFIX: Record<string, string> = { h1: "# ", h2: "## ", h3: "### ", p: "", li: "- " };

const inline = (inner: string) =>
  inner
    .replaceAll(
      /<a\b[^>]*?\bhref="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gu,
      (_, href: string, text: string) => `[${text}](${href})`,
    )
    .replaceAll(/<code>([\s\S]*?)<\/code>/gu, "`$1`")
    .replaceAll(/<[^>]+>/gu, "")
    .replaceAll(/&(?:amp|lt|gt|quot|#39);/gu, (entity) => ENTITIES[entity] ?? entity)
    .replaceAll(/\s+/gu, " ")
    .trim();

/**
 * For a document page's own static markup only, never upstream text: it knows headings,
 * paragraphs, list items, links and code, and ../worker/test/router-markdown.test.ts fails when the privacy page uses
 * any other element.
 */
export function docMarkdown(markup: string): string {
  let out = "";
  let previous = "";
  for (const [, tag = "p", inner = ""] of markup.matchAll(/<(h[1-3]|p|li)\b[^>]*>([\s\S]*?)<\/\1>/gu)) {
    // List items of one list sit on consecutive lines; every other block is its own paragraph.
    if (out !== "") out += tag === "li" && previous === "li" ? "\n" : "\n\n";
    out += `${BLOCK_PREFIX[tag] ?? ""}${inline(inner)}`;
    previous = tag;
  }
  return out;
}
