import type { Language } from "@boppin/texts/website";

export const CONTACT = "boppin@boppin.de";
export const TRACKER = "https://github.com/IIxauII/boppin/issues";
export const SOURCE_CODE = "https://github.com/IIxauII/boppin";

/**
 * `name` and `phone` are trademarks, so they stay as they are in every language. A listing not yet public shows
 * its `test` instead, when it has one: Play's closed test, which the developer account must run before Play lets
 * the app reach production, takes its testers from a Google Group, and Play's opt-in page, where a tester gets the
 * app, turns away anyone not in it, so the group comes first.
 */
export type StoreListing = {
  readonly name: string;
  readonly phone: "iPhone" | "Android";
  readonly url: Readonly<Record<Language, string>>;
  readonly public: boolean;
  readonly test?: { readonly group: string; readonly optIn: string };
};

/**
 * The App Store first, as Apple asks of its badge beside another store's. A listing shows only once it is public.
 * The App Store's plain address shows Apple's United States page on a computer, so a German reader gets
 * Apple's German one; an iPhone opens either at the reader's own storefront.
 */
export const STORE_LISTINGS: readonly StoreListing[] = [
  {
    name: "App Store",
    phone: "iPhone",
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
