import type { Language } from "@boppin/texts/website";

export const CONTACT = "boppin@boppin.de";
export const TRACKER = "https://github.com/IIxauII/boppin/issues";
export const SOURCE_CODE = "https://github.com/IIxauII/boppin";

/** `name` and `phone` are trademarks, so they stay as they are in every language. */
export type StoreListing = { name: string; phone: "iPhone" | "Android"; url: Record<Language, string>; public: boolean };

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
    url: { en: "https://play.google.com/store/apps/details?id=de.boppin", de: "https://play.google.com/store/apps/details?id=de.boppin" },
    public: false,
  },
];
