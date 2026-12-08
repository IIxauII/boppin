// Written by libs/texts/generate.mjs from en.json and de.json. Change those, then run `mise run //libs/texts:generate`.

export type Language = "en" | "de";

export interface Texts {
  readonly listingShareHeadline: string;
  readonly listingSendHeadline: string;
  readonly listingPickHeadline: string;
  readonly listingSearchHeadline: string;
  readonly listingChatReply: string;
}

export const TEXTS: Readonly<Record<Language, Texts>> = {
  en: {
    listingShareHeadline: "Share a bop.",
    listingSendHeadline: "Send.",
    listingPickHeadline: "Pick your app.",
    listingSearchHeadline: "Search bops.",
    listingChatReply: "that's a bop!",
  },
  de: {
    listingShareHeadline: "Teilen.",
    listingSendHeadline: "Senden.",
    listingPickHeadline: "Auswählen.",
    listingSearchHeadline: "Suchen.",
    listingChatReply: "richtiger Bop!",
  },
};
