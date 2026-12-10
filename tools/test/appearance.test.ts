import { afterEach, describe, expect, it } from "vitest";
import { type Appearance, startAppearance, type Theme } from "../appearance/appearance.ts";

let appearance: Appearance | undefined;
afterEach(async () => {
  await appearance?.close();
  appearance = undefined;
});

describe("the helper a UI test asks to turn its simulator light or dark", () => {
  it("answers with the theme once the simulator has turned", async () => {
    const turned: Theme[] = [];
    let turning: (() => void) | undefined;
    appearance = await startAppearance({
      set: (theme) =>
        new Promise((resolve) => {
          turning = () => {
            turned.push(theme);
            resolve();
          };
        }),
    });
    let answered = false;
    const response = fetch(`${appearance.url}/appearance/dark`).then((answer) => {
      answered = true;
      return answer;
    });
    await expect.poll(() => turning).toBeDefined();
    expect(answered).toBe(false);
    turning?.();
    const answer = await response;
    expect(answer.status).toBe(200);
    expect(await answer.text()).toBe("dark");
    expect(turned).toEqual(["dark"]);
  });

  it("says why when the simulator couldn't be turned", async () => {
    const lines: string[] = [];
    appearance = await startAppearance({ set: () => Promise.reject(new Error("No devices are booted.")), log: (line) => lines.push(line) });
    const response = await fetch(`${appearance.url}/appearance/light`);
    expect(response.status).toBe(500);
    expect(await response.text()).toBe("No devices are booted.");
    expect(lines).toEqual([expect.stringMatching(/ GET \/appearance\/light 500 No devices are booted\.$/)]);
  });

  it("turns nothing for any other request", async () => {
    const turned: Theme[] = [];
    appearance = await startAppearance({
      set: async (theme) => {
        turned.push(theme);
      },
    });
    expect((await fetch(`${appearance.url}/appearance/sepia`)).status).toBe(404);
    expect((await fetch(`${appearance.url}/appearance/dark`, { method: "POST" })).status).toBe(404);
    expect(turned).toEqual([]);
  });

  it("answers on localhost, the name a UI test may ask over plain http", async () => {
    appearance = await startAppearance({ set: async () => {} });
    const { port } = new URL(appearance.url);
    expect(await (await fetch(`http://localhost:${port}/appearance/light`)).text()).toBe("light");
  });
});
