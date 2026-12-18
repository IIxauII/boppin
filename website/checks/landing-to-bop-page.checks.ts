import type { Page } from "@playwright/test";
import {
  PHONE_WITH_TOUCH,
  LANDING,
  NOT_ANSWERING,
  REFUSED,
  SPOTIFY_LINK,
  appleState,
  appleTurnsReal,
  expect,
  paste,
  shownRows,
  test,
  typeUntilSuggested,
  whenStill,
} from "./pages";

/** Copy's look, against Share's ink: whether it is filled, as the Maker's is. */
const copyLook = (page: Page) =>
  page.evaluate(() => {
    const copy = document.querySelector(".pass-on [data-copy]")!;
    const ink = getComputedStyle(document.querySelector(".pass-on [data-share]")!).color;
    const style = getComputedStyle(copy);
    return {
      filled: copy.classList.contains("filled"),
      inkBackground: style.backgroundColor === ink,
      clear: style.backgroundColor === "rgba(0, 0, 0, 0)",
      visible: copy.checkVisibility(),
    };
  });

test("a pasted link ends on its bop page", async ({ openLanding, site }) => {
  const { page, posts, loads, problems } = await openLanding();
  await paste(page, SPOTIFY_LINK);
  await test.step("a pasted link ends on its bop page, opened once, with Copy filled and the address bar showing the plain short link", async () => {
    await expect(page).toHaveURL(site.PAGE);
    await page.waitForLoadState();
    const maker = await copyLook(page);
    expect
      .soft({
        bopPageLoads: loads.filter((url) => url.startsWith(site.PAGE)),
        filled: maker.filled,
        inkBackground: maker.inkBackground,
        visible: maker.visible,
        posts,
        problems,
      })
      .toEqual({
        bopPageLoads: [site.ARRIVAL],
        filled: true,
        inkBackground: true,
        visible: true,
        posts: [{ by: "script", url: SPOTIFY_LINK }],
        problems: [],
      });
  });
  await test.step("reloading it shows both buttons outlined", async () => {
    await page.reload();
    const receiver = await copyLook(page);
    expect
      .soft({ now: page.url(), filled: receiver.filled, clear: receiver.clear, visible: receiver.visible })
      .toEqual({ now: site.PAGE, filled: false, clear: true, visible: true });
  });
});

test("a picked Suggestion ends on its bop page, opened once, with Copy filled and the plain short link in the address bar", async ({
  openLanding,
  site,
}) => {
  const { page, posts, loads, problems } = await openLanding();
  await typeUntilSuggested(page, "blinding lig");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(site.PAGE);
  await page.waitForLoadState();
  const maker = await copyLook(page);
  expect({
    bopPageLoads: loads.filter((url) => url.startsWith(site.PAGE)).length,
    filled: maker.filled,
    posts,
    problems,
  }).toEqual({
    bopPageLoads: 1,
    filled: true,
    posts: [{ by: "script", url: site.SUGGESTED_ROWS[0]!.link }],
    problems: [],
  });
});

test("a Maker with a Saved music app stays on the bop page when that music app's real link arrives, which turns its button real", async ({
  openLanding,
  site,
}) => {
  // Apple Music is saved and has only a search link, so a Receiver would be Auto-opened on its real link arriving.
  const { wire, APPLE_LINK } = site;
  const { page, problems, live } = await openLanding({
    cookie: "saved-music-app=apple",
    socket: (ws) => {
      ws.send(wire.snapshot());
    },
  });
  await paste(page, SPOTIFY_LINK);
  await expect(page).toHaveURL(site.PAGE);
  const ws = await live;
  ws.send(wire.found([APPLE_LINK]));
  await appleTurnsReal(page);
  ws.send(wire.done());
  // An Auto-open would leave the page within this.
  await page.waitForTimeout(500);
  const apple = await appleState(page);
  expect({ now: page.url(), search: apple.search, href: apple.href, problems }).toEqual({
    now: site.PAGE,
    search: false,
    href: APPLE_LINK.url,
    problems: [],
  });
});

// A plain form post can't give up, and the bop button posts the box again: there is no Try again.
for (const [answer, message] of [
  ["refused", REFUSED],
  ["refused, can be tried again", NOT_ANSWERING],
] as const) {
  test(`without the script on a phone a refused paste shows its message above the box, which rests low, with the paste still in it and no Try again, when trying again ${answer === "refused" ? "can't" : "can"} help`, async ({
    openLanding,
  }) => {
    const { page, posts } = await openLanding({ script: false, screen: PHONE_WITH_TOUCH, answer });
    await page.fill("#url", "https://example.com/x");
    await page.keyboard.press("Enter");
    await expect(page.locator("#error")).toHaveText(message);
    const at = await page.evaluate(() => ({
      note: document.getElementById("error")!.getBoundingClientRect().bottom,
      field: document.querySelector(".field")!.getBoundingClientRect(),
      height: innerHeight,
    }));
    expect({
      text: await page.inputValue("#url"),
      tryAgain: await page.getByRole("button", { name: "Try again" }).count(),
      posts,
      gap: Math.round(at.field.top - at.note),
      low: at.height - at.field.bottom < 80,
    }).toEqual({
      text: "https://example.com/x",
      tryAgain: 0,
      posts: [{ by: "form", url: "https://example.com/x" }],
      gap: 8,
      low: true,
    });
  });
}

test("without the script a submitted link ends on its bop page", async ({ openLanding }) => {
  const { page, posts } = await openLanding({ script: false });
  await page.fill("#url", SPOTIFY_LINK);
  await page.keyboard.press("Enter");
  await expect(page.locator("h1.title")).toHaveText("Never Gonna Give You Up");
  expect(posts).toEqual([{ by: "form", url: SPOTIFY_LINK }]);
});

/** Where the record and the wordmark rest, once their moves are over, and the record's label: an image is a cover. */
async function atRest(page: Page) {
  await whenStill(page);
  return page.evaluate(() => {
    const box = (selector: string) => {
      const r = document.querySelector(selector)!.getBoundingClientRect();
      return [r.left, r.top, r.width].map(Math.round);
    };
    return {
      record: box(".deck"),
      wordmark: box(".hero .wordmark"),
      cover: document.querySelector(".deck .disc-label") instanceof HTMLImageElement,
    };
  });
}

test("back from the bop page shows the landing page at rest: the paste box empty and ready, the record and the wordmark where they rest", async ({
  openLanding,
  site,
}) => {
  const { page, suggests, problems } = await openLanding({ screen: PHONE_WITH_TOUCH });
  const rest = await atRest(page);
  await paste(page, SPOTIFY_LINK);
  await expect(page).toHaveURL(site.PAGE);
  await page.waitForLoadState();
  await page.goBack();
  await expect(page).toHaveURL(LANDING);
  await page.waitForLoadState();
  const back = await page.evaluate(() => {
    const input = document.getElementById("url") as HTMLInputElement;
    return {
      text: input.value,
      busy: input.form!.classList.contains("busy"),
      errors: document.querySelectorAll(".error").length,
    };
  });
  const record = await atRest(page);
  await typeUntilSuggested(page, "blinding lig");
  expect({ now: page.url(), back, record, rows: (await shownRows(page)).length, suggests, problems }).toEqual({
    now: LANDING,
    back: { text: "", busy: false, errors: 0 },
    record: rest,
    rows: 5,
    suggests: ["blinding lig"],
    problems: [],
  });
});

/** The note when a paste had no answer: Try again alone, its sentence there only for a screen reader. */
const noAnswerNote = (page: Page) =>
  page.evaluate(() => {
    const note = document.querySelector<HTMLElement>(".error");
    if (note === null) return null;
    const sentence = note.querySelector("p")!;
    return {
      alone: note.classList.contains("alone"),
      tryAgain: note.querySelector<HTMLElement>(".try-again")!.innerText.trim(),
      sentenceSeen: sentence.getBoundingClientRect().height > 1,
    };
  });

for (const [without, answer] of [
  ["without an answer", "fail-fetch"],
  ["whose answer can't be read", "error page"],
] as const) {
  test(`a paste ${without} shows Try again alone, posts no plain form, and Try again asks once more`, async ({
    openLanding,
  }) => {
    const { page, posts, problems } = await openLanding({ answer });
    await paste(page, SPOTIFY_LINK);
    await expect(page.locator(".error .try-again")).toBeVisible();
    const note = await noAnswerNote(page);
    await page.click(".error .try-again");
    await expect.poll(() => posts.length).toBe(2);
    expect({
      note,
      posts,
      now: page.url(),
      problems: problems.filter((problem) => !problem.includes("net::")),
    }).toEqual({
      note: { alone: true, tryAgain: "Try again", sentenceSeen: false },
      posts: [
        { by: "script", url: SPOTIFY_LINK },
        { by: "script", url: SPOTIFY_LINK },
      ],
      now: LANDING,
      problems: [],
    });
  });
}

test("a picked song without an answer shows Try again alone, the words kept in the box, posts no plain form, and Try again asks for the song once more", async ({
  openLanding,
  site,
}) => {
  const { page, posts } = await openLanding({ answer: "fail-fetch" });
  await typeUntilSuggested(page, "blinding lig");
  await page.keyboard.press("Enter");
  const link = site.SUGGESTED_ROWS[0]!.link;
  await expect(page.locator(".error .try-again")).toBeVisible();
  const note = await noAnswerNote(page);
  await page.click(".error .try-again");
  await expect.poll(() => posts.length).toBe(2);
  expect({ note, box: await page.inputValue("#url"), posts }).toEqual({
    note: { alone: true, tryAgain: "Try again", sentenceSeen: false },
    box: "blinding lig",
    posts: [
      { by: "script", url: link },
      { by: "script", url: link },
    ],
  });
});
