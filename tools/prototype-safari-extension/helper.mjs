// PROTOTYPE for #387, never merged. Runs on the Mac beside the simulator. It serves the stand-in music app's web page
// (/song, whose address tells boppin's Safari extension what to do), a page with a link to tap (/start), a 302 to
// any address (/bounce, standing for a boppin.de address the tab goes through), and keeps what the tests, the
// extension and the apps tell it (notes.jsonl, in the order heard). A test also names moments (windows.txt) whose
// seconds run.sh cuts out of everything the simulator logged.
//
// usage: node tools/prototype-safari-extension/helper.mjs <port> <out folder>
import { appendFileSync, mkdirSync } from "node:fs";
import { spawn } from "node:child_process";
import { createServer } from "node:http";

const [port, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const started = Date.now();

const html = (title, body, background = "#f3efe6") => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>
html, body { margin: 0; min-height: 100%; }
body { font-family: system-ui, sans-serif; color: #1b1035; background: ${background}; padding: 28px; box-sizing: border-box; }
.app { font-size: 13px; letter-spacing: .12em; text-transform: uppercase; font-weight: 700; }
.cover { margin: 22px 0; aspect-ratio: 1; border-radius: 18px; background: conic-gradient(from 40deg, #7b2ff7, #1fb6ff, #17c964, #ffd23f, #ff4d6d, #7b2ff7); }
h1 { margin: 0; font-size: 26px; }
p { margin: 6px 0 0; font-size: 17px; font-weight: 600; }
a { display: block; margin: 18px 0; padding: 18px; border-radius: 12px; background: #1b1035; color: #fff; font-size: 20px; font-weight: 700; text-decoration: none; }
</style>
</head>
<body>
${body}
</body>
</html>
`;

const escape = (text) => text.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

const answer = (request) => {
  const asked = new URL(request.url, "http://localhost");
  const p = asked.searchParams;
  switch (asked.pathname) {
    case "/song": {
      keep({ who: "helper", what: "the music app's page was asked for", page: asked.search, referer: request.headers.referer ?? "" });
      // `page-sends` has the page's own script, not the extension's, move the tab: the same navigation without boppin.
      const own = p.get("page-sends");
      const script = own ? `<script>addEventListener("load", () => { fetch("/note?who=page&what=page%20script%20sets%20the%20location"); location.href = ${JSON.stringify(own)}; });</script>` : "";
      const tap = p.get("tap") ? `<a id="tap" href="${escape(p.get("tap"))}">Open in the app</a>` : "";
      return { html: html("Blade Runner Blues", `<div class="app">The sender's music app's page</div>${tap}<div class="cover"></div><h1>Blade Runner Blues</h1><p>Vangelis</p>${script}`) };
    }
    case "/start": {
      keep({ who: "helper", what: "the start page was asked for" });
      return { html: html("A page with a link", `<div class="app">Another site</div><a id="go" href="${escape(p.get("to") ?? "/song")}">The song link</a>`, "#dfe9ff") };
    }
    case "/landed":
      keep({ who: "helper", what: "a page no app takes was loaded", page: asked.search });
      return { html: html("Landed", `<div class="app">Landed in Safari: ${escape(p.get("by") ?? "")}</div>`, "#ffd9a8") };
    case "/bounce": {
      const to = p.get("to") ?? "/landed?by=bounce-without-to";
      keep({ who: "helper", what: "bounced with a 302", to });
      return { status: 302, location: to };
    }
    case "/note":
      keep(Object.fromEntries(p));
      return "ok";
    case "/window": {
      const name = (p.get("name") ?? "moment").replace(/[^a-z0-9-]/gi, "-");
      const now = Date.now();
      appendFileSync(`${out}/windows.txt`, `${name}\t${stamp(now - 1000 * Number(p.get("before") ?? 6))}\t${stamp(now + 1000 * Number(p.get("after") ?? 2))}\n`);
      return "ok";
    }
    case "/ready":
      return "ok";
    default:
      return null;
  }
};

// As the simulator's log writes a time: the Mac's own, to the millisecond.
const stamp = (ms) => {
  const d = new Date(ms);
  const p = (n, width = 2) => String(n).padStart(width, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`;
};

const heard = [];
let listeners = [];
const keep = (entry) => {
  heard.push(entry);
  listeners = listeners.filter((listener) => !listener(entry));
  const line = JSON.stringify({ at: Number(((Date.now() - started) / 1000).toFixed(2)), ...entry });
  appendFileSync(`${out}/notes.jsonl`, `${line}\n`);
  console.log(line);
};

// #405: a test waits here until somebody has told the helper `what` in a `case`, so it asks the app nothing while
// the record turns. Answers "heard", or "not heard" after `timeout` ms.
const waitToHear = (p) =>
  new Promise((resolve) => {
    const fits = (entry) => entry.case === p.get("case") && entry.what.startsWith(p.get("what"));
    if (heard.some(fits)) return resolve("heard");
    const listener = (entry) => {
      if (!fits(entry)) return false;
      resolve("heard");
      return true;
    };
    listeners.push(listener);
    setTimeout(() => {
      listeners = listeners.filter((other) => other !== listener);
      resolve("not heard");
    }, Number(p.get("timeout") ?? 10000));
  });

// #405: the simulator's screen as a video, every frame it drew: a screenshot a second can miss the first frame.
let recording = null;
const record = (name) =>
  new Promise((resolve) => {
    mkdirSync(`${out}/video`, { recursive: true });
    const child = spawn("xcrun", ["simctl", "io", "booted", "recordVideo", "--codec", "h264", "--force", `${out}/video/${name}.mp4`]);
    recording = { name, child, ended: new Promise((ended) => child.on("exit", ended)) };
    const go = (how) => {
      keep({ who: "helper", what: "recording", video: name, how });
      resolve("ok");
    };
    const late = setTimeout(() => go("not said to have started within 8 s"), 8000);
    const said = (data) => {
      if (!String(data).includes("Recording started")) return;
      clearTimeout(late);
      go("started");
    };
    child.stderr.on("data", said);
    child.stdout.on("data", said);
  });
const stopRecording = async () => {
  if (!recording) return "nothing to stop";
  const { name, child, ended } = recording;
  recording = null;
  child.kill("SIGINT");
  await Promise.race([ended, new Promise((resolve) => setTimeout(resolve, 10000))]);
  keep({ who: "helper", what: "recorded", video: name });
  return "ok";
};

// #405: a music app's page that takes 6 s to arrive, in four parts, in a colour nothing of boppin's or iOS's has. It
// tells what it sees of itself: its first paint, its load, whether it can make a sound, and what is done to it.
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const pageScript = (name, spa) => `<script>
const note = (what, more = {}) => fetch("/note?" + new URLSearchParams({ who: "page", case: ${JSON.stringify(name)}, what, ms: String(Math.round(performance.now())), ...more }), { keepalive: true }).catch(() => {});
new PerformanceObserver((list) => list.getEntries().forEach((e) => note("painted: " + e.name, { paintedAt: String(Math.round(e.startTime)) }))).observe({ type: "paint", buffered: true });
const metrics = () => ({ scrollY: String(Math.round(scrollY)), innerWidth: String(innerWidth), innerHeight: String(innerHeight), scrollHeight: String(document.documentElement.scrollHeight), tracks: String(document.querySelectorAll("li").length) });
addEventListener("load", () => note("loaded", metrics()));
document.addEventListener("visibilitychange", () => note("page is " + document.visibilityState));
let scrolled = 0;
addEventListener("scroll", () => { clearTimeout(scrolled); scrolled = setTimeout(() => note("scrolled", metrics()), 300); });
for (const kind of ["touchstart", "click"]) addEventListener(kind, (e) => note("page got a " + kind, { on: e.target.id || e.target.tagName }), { capture: true, passive: true });
// Half a minute of a 440 Hz tone, 8 bits at 8 kHz.
const rate = 8000, n = rate * 30, wav = new DataView(new ArrayBuffer(44 + n));
const put = (at, text) => [...text].forEach((c, i) => wav.setUint8(at + i, c.charCodeAt(0)));
put(0, "RIFF"); wav.setUint32(4, 36 + n, true); put(8, "WAVEfmt "); wav.setUint32(16, 16, true); wav.setUint16(20, 1, true); wav.setUint16(22, 1, true);
wav.setUint32(24, rate, true); wav.setUint32(28, rate, true); wav.setUint16(32, 1, true); wav.setUint16(34, 8, true); put(36, "data"); wav.setUint32(40, n, true);
for (let i = 0; i < n; i++) wav.setUint8(44 + i, 128 + 60 * Math.sin((2 * Math.PI * 440 * i) / rate));
const sound = new Audio(URL.createObjectURL(new Blob([wav.buffer], { type: "audio/wav" })));
let last = "";
const say = (how) => { if (how !== last) note("sound: " + how, { currentTime: sound.currentTime.toFixed(2) }); last = how; };
const tryToPlay = () => sound.play().then(() => say("plays"), (error) => say("refused, " + error.name));
let tries = 0;
const trying = setInterval(() => { if (++tries > 40) return clearInterval(trying); if (sound.paused) tryToPlay(); }, 1000);
tryToPlay();
const context = new AudioContext();
note("AudioContext: " + context.state);
context.onstatechange = () => note("AudioContext: " + context.state);
const played = () => { note("Play was tapped"); document.getElementById("said").textContent = "Playing"; tryToPlay(); };
${spa ? 'setTimeout(() => { history.replaceState({}, "", location.href + "&replaced=1"); note("the page replaced its address"); }, 2000);' : ""}
</script>`;
// `empty` keeps the page without anything to draw for that many ms after its head has arrived.
const listen = async (p, response) => {
  const name = p.get("case") ?? "";
  keep({ who: "helper", what: "the music app's page was asked for", case: name });
  response.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" });
  response.write(`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Blade Runner Blues</title>
<style>
html, body { margin: 0; background: #ff00c8; }
body { font: 600 17px system-ui; color: #fff; padding: 24px; box-sizing: border-box; }
h1 { font-size: 30px; margin: 12px 0; }
.art { aspect-ratio: 1; background: conic-gradient(#ff00c8, #ff50dc, #c8009c, #ff00c8); border: 6px solid #fff; }
button, .more { display: block; width: 100%; box-sizing: border-box; margin: 14px 0; padding: 16px; border: 0; border-radius: 12px; background: #fff; color: #a0007d; font: 700 19px system-ui; text-align: center; text-decoration: none; }
li { padding: 14px 0; border-bottom: 1px solid #fff; }
.banner { position: fixed; left: 0; right: 0; top: 0; padding: 14px; background: #c8009c; z-index: 2147483647; text-align: center; }
</style>
${pageScript(name, p.get("spa"))}
</head>
<body>
`);
  await pause(Number(p.get("empty") ?? 0));
  response.write(`<p style="margin-top:48px">The sender's music app's page</p>
<h1>Blade Runner Blues</h1>
<p>Vangelis, from the first part of the page. ${"The page goes on arriving for six seconds. ".repeat(8)}</p>
`);
  await pause(1000);
  response.write(`<div class="banner">Get the music app (a banner over everything)</div><div class="art"></div>${"<!-- filler -->".repeat(200)}\n`);
  await pause(2000);
  response.write(`<button id="play" onclick="played()">Play the song</button><p id="said">Stopped</p><a class="more" id="more" href="/landed?by=link-on-the-page">More by Vangelis</a>\n`);
  await pause(3000);
  response.end(`<ol>${Array.from({ length: 30 }, (_, i) => `<li>Track ${i + 1}</li>`).join("")}</ol></body></html>`);
};

const later = async (asked, response) => {
  const p = asked.searchParams;
  if (asked.pathname === "/listen") return listen(p, response);
  let said = "ok";
  if (asked.pathname === "/hold") await pause(Number(p.get("ms")));
  if (asked.pathname === "/heard") said = await waitToHear(p);
  if (asked.pathname === "/record") said = await record(p.get("name"));
  if (asked.pathname === "/record-stop") said = await stopRecording();
  response.writeHead(200, { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store", "Content-Type": "text/plain" });
  response.end(said);
};

createServer((request, response) => {
  const asked = new URL(request.url, "http://localhost");
  if (["/listen", "/hold", "/heard", "/record", "/record-stop"].includes(asked.pathname)) {
    later(asked, response).catch((error) => console.error(error));
    return;
  }
  const said = answer(request);
  const cors = { "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store" };
  if (said?.status === 302) {
    response.writeHead(302, { ...cors, Location: said.location });
    response.end();
  } else if (said !== null && typeof said === "object") {
    response.writeHead(200, { ...cors, "Content-Type": "text/html; charset=utf-8" });
    response.end(said.html);
  } else {
    response.writeHead(said === null ? 404 : 200, { ...cors, "Content-Type": "text/plain" });
    response.end(said ?? "no such thing");
  }
}).listen(Number(port), () => console.log(`helper at http://localhost:${port}`));
