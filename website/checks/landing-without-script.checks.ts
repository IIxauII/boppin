import { PHONE_AND_DESKTOP, expect, test } from "./pages";

const NEEDS_SCRIPT = "boppin needs JavaScript to convert a song link.";

for (const viewport of PHONE_AND_DESKTOP) {
  test(`at ${viewport.width} px without the script the paste box says it needs JavaScript, and Enter in it sends nothing`, async ({
    openLanding,
  }) => {
    const { page, submits, suggests, loads } = await openLanding({ script: false, viewport });
    // getByText passes over the text in a <noscript>.
    const says = page.locator("form.convert noscript p");
    await expect(says).toBeInViewport();
    expect(await says.textContent()).toBe(NEEDS_SCRIPT);
    const address = page.url();
    await page.fill("#url", "blinding lig");
    await page.keyboard.press("Enter");
    await page.waitForTimeout(300);
    expect({
      combobox: await page.getByRole("combobox").count(),
      clear: await page.locator("[data-clear]").isVisible(),
      typedInAnAddress: [page.url(), ...loads].some((url) => url.includes("blinding")),
      now: new URL(page.url()).pathname,
      submits,
      suggests,
    }).toEqual({
      combobox: 0,
      clear: false,
      typedInAnAddress: false,
      now: new URL(address).pathname,
      submits: [],
      suggests: [],
    });
  });
}

test("with the script the paste box doesn't say it needs JavaScript", async ({ openLanding }) => {
  const { page } = await openLanding();
  await expect(page.locator("form.convert noscript p")).toHaveCount(0);
});
