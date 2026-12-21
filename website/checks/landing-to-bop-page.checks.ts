import type { Page } from "@playwright/test";
import {
  PHONE_WITH_TOUCH,
  LANDING,
  NOT_ANSWERING,
  SPOTIFY_LINK,
  appleState,
  appleTurnsReal,
  boxes,
  expect,
  paste,
  shownRows,
  test,
  typeUntilSuggested,
  whenStill,
} from "./pages";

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
  const { page, submits, loads, problems } = await openLanding();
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
        submits,
        problems,
      })
      .toEqual({
        bopPageLoads: [site.ARRIVAL],
        filled: true,
        inkBackground: true,
        visible: true,
        submits: [SPOTIFY_LINK],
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
  const { page, submits, loads, problems } = await openLanding();
  await typeUntilSuggested(page, "blinding lig");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(site.PAGE);
  await page.waitForLoadState();
  const maker = await copyLook(page);
  expect({
    bopPageLoads: loads.filter((url) => url.startsWith(site.PAGE)).length,
    filled: maker.filled,
    submits,
    problems,
  }).toEqual({
    bopPageLoads: 1,
    filled: true,
    submits: [site.SUGGESTED_ROWS[0]!.link],
    problems: [],
  });
});

test("a Maker with a Saved music app stays on the bop page when that music app's real link arrives, which turns its button real", async ({
  openLanding,
  site,
}) => {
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
  await page.waitForTimeout(500);
  const apple = await appleState(page);
  expect({ now: page.url(), search: apple.search, href: apple.href, problems }).toEqual({
    now: site.PAGE,
    search: false,
    href: APPLE_LINK.url,
    problems: [],
  });
});

async function atRest(page: Page) {
  await whenStill(page);
  return {
    ...(await boxes(page, { record: ".deck", wordmark: ".hero .wordmark" })),
    cover: await page.evaluate(() => document.querySelector(".deck .disc-label") instanceof HTMLImageElement),
  };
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
    const input = document.querySelector<HTMLInputElement>("#url")!;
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

test("a paste without an answer shows Try again alone, and Try again asks once more", async ({ openLanding }) => {
  const { page, submits, problems } = await openLanding({ answer: "no answer" });
  await paste(page, SPOTIFY_LINK);
  await expect(page.locator(".error .try-again")).toBeVisible();
  const note = await noAnswerNote(page);
  await page.click(".error .try-again");
  await expect.poll(() => submits.length).toBe(2);
  expect({
    note,
    submits,
    now: page.url(),
    problems: problems.filter((problem) => !problem.includes("net::")),
  }).toEqual({
    note: { alone: true, tryAgain: "Try again", sentenceSeen: false },
    submits: [SPOTIFY_LINK, SPOTIFY_LINK],
    now: LANDING,
    problems: [],
  });
});

test("a paste whose answer can't be read says a music app isn't answering, with Try again, which asks once more", async ({
  openLanding,
  site,
}) => {
  const { page, submits, problems } = await openLanding({ answer: (post) => (post === 0 ? "unreadable" : "bop") });
  await paste(page, SPOTIFY_LINK);
  await expect(page.locator("#error")).toHaveText(NOT_ANSWERING);
  await page.click(".error .try-again");
  await expect(page).toHaveURL(site.PAGE);
  expect({ submits, problems }).toEqual({ submits: [SPOTIFY_LINK, SPOTIFY_LINK], problems: [] });
});

test("a picked song without an answer shows Try again alone, the words kept in the box, and Try again asks for the song once more", async ({
  openLanding,
  site,
}) => {
  const { page, submits } = await openLanding({ answer: "no answer" });
  await typeUntilSuggested(page, "blinding lig");
  await page.keyboard.press("Enter");
  const link = site.SUGGESTED_ROWS[0]!.link;
  await expect(page.locator(".error .try-again")).toBeVisible();
  const note = await noAnswerNote(page);
  await page.click(".error .try-again");
  await expect.poll(() => submits.length).toBe(2);
  expect({ note, box: await page.inputValue("#url"), submits }).toEqual({
    note: { alone: true, tryAgain: "Try again", sentenceSeen: false },
    box: "blinding lig",
    submits: [link, link],
  });
});
