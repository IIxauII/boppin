import { describe, expect, it } from "vitest";
import { privacyPage } from "../src/privacy";

const CREDIT_LINES = {
  en: "Apple Music and iPhone are trademarks of Apple Inc., registered in the U.S. and other countries. App Store is a service mark of Apple Inc., registered in the U.S. and other countries.",
  de: "Apple Music und iPhone sind Marken der Apple Inc., die in den USA und weiteren Ländern eingetragen sind. App Store ist eine Dienstleistungsmarke der Apple Inc., die in den USA und weiteren Ländern eingetragen ist.",
} as const;

describe("Privacy policy and terms", () => {
  it.each(Object.entries(CREDIT_LINES) as [keyof typeof CREDIT_LINES, string][])("carries Apple's credit line once, in its terms, in %s", async (language, line) => {
    const page = await privacyPage(language).text();
    expect(page.split(line)).toHaveLength(2);
    expect(page.indexOf(line)).toBeGreaterThan(page.indexOf('<h2 id="terms">'));
  });
});
