import type { Page } from "@playwright/test";
import { CLIPBOARD_ALLOWED, RECORD_SETTLES, expect, installClock, stopClock, test, turning } from "./pages";

type Spot = readonly [number, number];
type BopRecord = Readonly<ReturnType<typeof recordOn>>;

// Chromium folds the pointer moves made within one frame into one, so each move waits until the page has seen it.
const watchPointer = (page: Page) =>
  page.evaluate(() => {
    document.addEventListener(
      "pointermove",
      (event) => {
        window.pointerAt = `${event.clientX},${event.clientY}`;
      },
      true,
    );
  });

async function moveTo(page: Page, [x, y]: Spot) {
  await page.mouse.move(x, y);
  await expect.poll(() => page.evaluate(() => window.pointerAt)).toBe(`${x},${y}`);
}

// The disc slides by CSS, in real time, so the spots are read once it stands still.
const spots = (page: Page) =>
  page
    .locator(".cover .platter")
    .evaluate(async (platter: HTMLElement): Promise<{ [side in "right" | "below" | "left" | "above"]: Spot }> => {
      await Promise.all(platter.parentElement!.getAnimations().map((slide) => slide.finished.catch(() => {})));
      const box = platter.getBoundingClientRect();
      const x = Math.round(box.left + box.width / 2);
      const y = Math.round(box.top + box.height / 2);
      const reach = Math.round(platter.offsetWidth * 0.3);
      return { right: [x + reach, y], below: [x, y + reach], left: [x - reach, y], above: [x, y - reach] };
    });

// The lean follows the pointer and moves where the middle shows, so the pointer needs two goes to rest on a spot.
async function restOn(page: Page, spot: "right" | "below") {
  for (let go = 0; go < 2; go++) {
    await moveTo(page, (await spots(page))[spot]);
    await page.clock.runFor(RECORD_SETTLES);
  }
  return spots(page);
}

const cornerOfTheSleeve = (page: Page) =>
  page.locator(".cover").evaluate((cover): Spot => {
    const box = cover.getBoundingClientRect();
    return [Math.round(box.left + 8), Math.round(box.top + 8)];
  });

const recordOn = (page: Page) => ({
  rpm: () => turning(page, ".cover .platter"),
  lean: () =>
    page
      .locator(".cover")
      .evaluate((cover: HTMLElement) => ["--lean-x", "--lean-y"].map((name) => cover.style.getPropertyValue(name))),
  dust: () =>
    page.locator(".cover .platter").evaluate((platter) => ({
      live: platter.classList.contains("live"),
      width: platter.querySelector<HTMLCanvasElement>("canvas.dust")?.width ?? 0,
    })),
  isOut: () => page.locator(".cover").evaluate((cover) => cover.classList.contains("spinning")),
});

async function sweptRound(page: Page, { rpm }: BopRecord) {
  let at = await restOn(page, "right");
  await moveTo(page, at.right);
  await moveTo(page, at.below);
  await page.clock.runFor(20);
  const [along] = await rpm();
  at = await restOn(page, "below");
  const [calm] = await rpm();
  for (const spot of [at.below, at.right, at.above, at.left, at.below]) await moveTo(page, spot);
  await page.clock.runFor(20);
  const [against] = await rpm();
  return { along, calm, against };
}

async function clicked(page: Page, { isOut, rpm }: BopRecord, corner: Spot, out: boolean) {
  await page.mouse.click(...corner);
  await expect.poll(isOut).toBe(out);
  await page.clock.runFor(RECORD_SETTLES);
  return rpm();
}

test("the record under the pointer", async ({ openBopPage }) => {
  const { page, problems } = await openBopPage({
    looking: false,
    permissions: CLIPBOARD_ALLOWED,
    beforeLoad: installClock,
  });
  await stopClock(page);
  const record = recordOn(page);
  await test.step("the script takes the record over: one turning at 2 rpm, with its dust drawn", async () => {
    const dust = await record.dust();
    expect.soft(dust.live).toBe(true);
    expect.soft(dust.width).toBeGreaterThan(0);
    expect.soft(await record.rpm()).toEqual([2]);
  });

  await watchPointer(page);
  const corner = await cornerOfTheSleeve(page);
  await test.step("under the pointer the record turns at 5 rpm, and with the pointer in a corner it leans nearly its 6°", async () => {
    await moveTo(page, corner);
    await page.clock.runFor(RECORD_SETTLES);
    const [leanX, leanY] = (await record.lean()).map((angle) => Number(angle.replace("deg", "")));
    expect.soft(await record.rpm()).toEqual([5]);
    expect.soft(leanX).toBeGreaterThan(5);
    expect.soft(leanX).toBeLessThanOrEqual(6);
    expect.soft(leanY).toBeLessThan(-5);
    expect.soft(leanY).toBeGreaterThanOrEqual(-6);
  });

  await test.step("a quarter turn of the pointer along the spin speeds the record up by 3 rpm, the nudge fades, and a full turn against it turns the record backwards", async () => {
    const { along, calm, against } = await sweptRound(page, record);
    // A quarter turn adds 3 rpm to the 5, and four against the spin take off 12, each a little faded a frame later.
    expect.soft(along).toBeGreaterThan(7.3);
    expect.soft(along).toBeLessThan(8.7);
    expect.soft(calm).toBe(5);
    expect.soft(against).toBeGreaterThan(-8);
    expect.soft(against).toBeLessThan(-5.5);
    await page.clock.runFor(RECORD_SETTLES);
  });

  await test.step("a click plays the record at 16 rpm, a second click ends that, and with the pointer gone it is back at 2 rpm and straight", async () => {
    const playing = await clicked(page, record, corner, true);
    const stopped = await clicked(page, record, corner, false);
    await moveTo(page, [380, 830]);
    await page.clock.runFor(RECORD_SETTLES);
    expect
      .soft({ playing, stopped, gone: { rpm: await record.rpm(), lean: await record.lean() }, problems })
      .toEqual({ playing: [16], stopped: [5], gone: { rpm: [2], lean: ["", ""] }, problems: [] });
  });
});

test("with reduced motion the script leaves the record alone, and a click still slides it out", async ({
  openBopPage,
}) => {
  const { page, problems } = await openBopPage({ looking: false, reducedMotion: "reduce" });
  const state = () =>
    page.locator(".cover").evaluate((cover) => ({
      live: cover.querySelector(".platter")!.classList.contains("live"),
      dust: cover.querySelectorAll("canvas").length,
      turnings: cover.querySelector(".platter")!.getAnimations().length,
      out: cover.classList.contains("spinning"),
    }));
  const before = await state();
  await page.click(".cover");
  const after = await state();
  expect({ before, after: { turnings: after.turnings, out: after.out }, problems }).toEqual({
    before: { live: false, dust: 0, turnings: 0, out: false },
    after: { turnings: 0, out: true },
    problems: [],
  });
});
