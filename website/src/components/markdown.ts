// The layout follows Cloudflare's "Markdown for Agents" converter, so an agent gets the same shape as from a zone that
// has it switched on.

import { cacheControl } from "../rules/cache-control";
import type { PageOptions } from "./layout";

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

/** A space, angle bracket or parenthesis would end the link's destination early. */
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

// AI crawlers read this as permission: search and ai-input let an agent find and quote a page, and ai-train lets a
// future model learn that boppin exists.
const CONTENT_SIGNAL = "search=yes, ai-input=yes, ai-train=yes";

export function markdownResponse(options: PageOptions, markdown: string): Response {
  const text = `${frontmatter(options)}${markdown.trimEnd()}\n`;
  const headers = new Headers();
  headers.set("Content-Type", "text/markdown; charset=utf-8");
  headers.set("Vary", "Accept");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Cache-Control", cacheControl(options.kept));
  headers.set("Content-Signal", CONTENT_SIGNAL);
  if (options.noindex === true) headers.set("X-Robots-Tag", "noindex");
  // Bytes over four, rounded down: the estimate Cloudflare's converter uses, not a tokenizer's count.
  headers.set("X-Markdown-Tokens", String(Math.floor(new TextEncoder().encode(text).length / 4)));
  return new Response(text, { status: options.status ?? 200, headers });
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

/** For our own static markup, never upstream text: it knows just headings, paragraphs, list items, links and code. */
export function docMarkdown(markup: string): string {
  let out = "";
  let previous = "";
  for (const [, tag = "p", inner = ""] of markup.matchAll(/<(h[1-3]|p|li)\b[^>]*>([\s\S]*?)<\/\1>/gu)) {
    if (out !== "") out += tag === "li" && previous === "li" ? "\n" : "\n\n";
    out += `${BLOCK_PREFIX[tag] ?? ""}${inline(inner)}`;
    previous = tag;
  }
  return out;
}
