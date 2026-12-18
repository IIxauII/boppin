// PROTOTYPE for #482, not production: the worker bench.mjs times in workerd.
import { landing, options, renderPage, withJsxRenderer, withOwnRenderer } from "./cases";

declare const WARM: number;
declare const TODAY: boolean;

let atStart = "not tried";
for (let i = 0; i < WARM; i++) {
  renderPage(landing(TODAY), "warm");
  atStart = `rendered ${renderPage(options("no artist", TODAY), "warm").length} characters while starting`;
}
// Can Hono's own renderer draw a page while the Worker starts?
let honoAtStart = "pending";
void Promise.resolve(withJsxRenderer(options("plain", false)).request("https://boppin.de/")).then(
  async (response) => {
    honoAtStart = `${response.status} ${(await response.text()).slice(0, 80)}`;
  },
  (error: unknown) => {
    honoAtStart = String(error);
  },
);

export default {
  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === "/start") return Response.json({ atStart, honoAtStart });
    if (url.pathname === "/a") return withJsxRenderer(options("looking", false)).fetch(request);
    if (url.pathname === "/b") return withOwnRenderer(options("looking", false)).fetch(request);
    const times = Number(url.searchParams.get("n"));
    let length = 0;
    for (let i = 0; i < times; i++) length += renderPage(options("looking", TODAY), "n0nce").length;
    return new Response(String(length));
  },
};
