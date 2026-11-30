// PROTOTYPE for #18: asks the throwaway routes on a local Worker and writes the answers to samples.json.
// node docs/prototypes/app-api/capture.mjs   (with `npx wrangler dev --port 8799` running)
import { writeFileSync } from "node:fs";

const base = "http://127.0.0.1:8799";
const out = {};

async function call(name, method, path, body) {
  const started = Date.now();
  const response = await fetch(base + path, { method, body: body && JSON.stringify(body) });
  const ms = Date.now() - started;
  let json = null;
  const text = await response.text();
  try { json = JSON.parse(text); } catch { json = text.slice(0, 200); }
  out[name] = { method, path, body: body ?? null, status: response.status, ms, answer: json };
  console.log(name, response.status, `${ms} ms`, JSON.stringify(json).slice(0, 110));
  return json;
}

function listen(id) {
  return new Promise((resolve) => {
    const messages = [];
    const started = Date.now();
    const socket = new WebSocket(`${base.replace("http", "ws")}/api/v1/bops/${id}/live`);
    socket.onmessage = (event) => messages.push({ ms: Date.now() - started, ...JSON.parse(event.data) });
    socket.onclose = () => resolve(messages);
    setTimeout(() => { socket.close(); resolve(messages); }, 40_000);
  });
}

// An app that gives up early: is the paste still finished? Then the same link again, as Try again would.
async function givingUp(name, link, afterMs) {
  const started = Date.now();
  try {
    await fetch(`${base}/api/v1/bops`, { method: "POST", body: JSON.stringify({ text: link }), signal: AbortSignal.timeout(afterMs) });
    console.log(name, "answered before giving up");
  } catch {
    console.log(name, `gave up after ${Date.now() - started} ms`);
  }
  await new Promise((resolve) => setTimeout(resolve, 4000));
  await call(`${name}:again`, "POST", "/api/v1/bops", { text: link });
}

const shared = "Listen to Shape of You by Ed Sheeran https://open.spotify.com/track/7qiZfU4dY1lWllzX7mPBI3?si=x";
const made = await call("make:new", "POST", "/api/v1/bops", { text: shared });
await call("read:looking", "GET", `/api/v1/bops/${made.bop.id}`);
await call("make:again-while-looking", "POST", "/api/v1/bops", { text: shared });
if (made.looking) out["live:running"] = { messages: await listen(made.bop.id) };
const id = made.bop.id;
await call("make:known", "POST", "/api/v1/bops", { text: shared });
await call("read", "GET", `/api/v1/bops/${id}`);
out["live:idle"] = { messages: await listen(id) };
await call("read:missing", "GET", "/api/v1/bops/aaaaaaaa");
await call("refuse:album", "POST", "/api/v1/bops", { text: "https://open.spotify.com/album/5Z9iiGl2FcIfa3BMiv6OIw" });
await call("refuse:amazon", "POST", "/api/v1/bops", { text: "Listen to Be Sweet by Japanese Breakfast on Amazon Music https://music.amazon.de/tracks/B08X2" });
await call("refuse:site", "POST", "/api/v1/bops", { text: "https://example.com/song" });
await call("refuse:words", "POST", "/api/v1/bops", { text: "be sweet japanese breakfast" });
await call("refuse:qq-short", "POST", "/api/v1/bops", { text: "https://c6.y.qq.com/base/fcgi-bin/u?__=abc123" });
await call("refuse:missing-bop", "POST", "/api/v1/bops", { text: "https://boppin.de/s/aaaaaaaa" });
await call("refuse:bad-body", "POST", "/api/v1/bops", { words: "x" });
await call("suggest:words", "POST", "/api/v1/suggestions", { text: "be sweet japanese" });
await call("suggest:short", "POST", "/api/v1/suggestions", { text: "be" });
await call("suggest:none", "POST", "/api/v1/suggestions", { text: "qqzzxxkkvvjj" });
await call("suggest:link", "POST", "/api/v1/suggestions", { text: "deezer.com/track/3135556" });
await call("suggest:isrc", "POST", "/api/v1/suggestions", { text: "GBARL9300135" });
await call("apps", "GET", "/api/v1/apps");
await call("unknown-route", "GET", "/api/v1/nothing");

writeFileSync(new URL("./samples.json", import.meta.url), JSON.stringify(out, null, 2) + "\n");
