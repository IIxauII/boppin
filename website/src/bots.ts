import { anyCase } from "@boppin/paste";

// Link-preview fetchers. They must always get the HTML page with Open Graph tags, never a redirect.
// Every entry names a fetcher, not an app: an app's name alone would also match its in-app browser,
// where a real person is looking at the page.
const PREVIEW_BOTS = anyCase(
  /facebookexternalhit|facebot|twitterbot|whatsapp\/|telegrambot|slackbot|slack-imgproxy|discordbot|linkedinbot|applebot|skypeuripreview|pinterestbot|pinterest\/0\.|redditbot|mastodon\/|snap url preview|line-poker|googlebot|bingbot|duckduckbot|embedly|iframely|vkshare|bitlybot/u,
);

export function isPreviewBot(userAgent: string | null): boolean {
  return userAgent !== null && PREVIEW_BOTS.test(userAgent);
}
