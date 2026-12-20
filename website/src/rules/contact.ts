import type { Language } from "@boppin/texts/website";

export const CONTACT = "boppin@boppin.de";
export const TRACKER = "https://github.com/IIxauII/boppin/issues";
export const SOURCE_CODE = "https://github.com/IIxauII/boppin";

/** `name` and `phone` are trademarks, so they stay as they are in every language. */
export type StoreListing = {
  readonly name: string;
  readonly phone: "iPhone" | "Android";
  readonly url: Readonly<Record<Language, string>>;
  readonly public: boolean;
  /**
   * Play asks for a closed test before production, and its opt-in page turns away anyone not in the test's Google
   * Group, so the group comes first.
   */
  readonly test?: { readonly group: string; readonly optIn: string };
};

/** The App Store first, as Apple asks of its badge beside another store's. */
export const STORE_LISTINGS: readonly StoreListing[] = [
  {
    name: "App Store",
    phone: "iPhone",
    // On a computer the plain address shows Apple's United States page, so a German reader gets the German one.
    url: { en: "https://apps.apple.com/app/id6841894901", de: "https://apps.apple.com/de/app/id6841894901" },
    public: true,
  },
  {
    name: "Google Play",
    phone: "Android",
    url: {
      en: "https://play.google.com/store/apps/details?id=de.boppin",
      de: "https://play.google.com/store/apps/details?id=de.boppin",
    },
    public: false,
    test: {
      group: "https://groups.google.com/g/bopping-test",
      optIn: "https://play.google.com/apps/testing/de.boppin",
    },
  },
];
