// PROTOTYPE for #386, never merged. Runs on the Mac beside the simulator while the UI tests try each way in. It
// serves the page Safari shares from, keeps what the tests, the boppin app, its intents, its action and the
// stand-in music app tell it (notes.jsonl, in the order heard), and holds the mode a test sets for an intent to read:
// an intent's own parameters can't be set from a control. A test also names moments (windows.txt) whose seconds
// run.sh then cuts out of everything the simulator logged.
//
// usage: node tools/prototype-ways-in/helper.mjs <port> <out folder>
import { appendFileSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";

const [port, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });

let mode = "none";
const started = Date.now();

const page = (landed) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Blade Runner Blues</title>
<style>
html, body { margin: 0; min-height: 100%; }
body { font-family: system-ui, sans-serif; color: #1b1035; background: ${landed ? "#ffd9a8" : "#f3efe6"}; padding: 28px; box-sizing: border-box; }
.app { font-size: 13px; letter-spacing: .12em; text-transform: uppercase; font-weight: 700; }
.cover { margin: 22px 0; aspect-ratio: 1; border-radius: 18px; background: conic-gradient(from 40deg, #7b2ff7, #1fb6ff, #17c964, #ffd23f, #ff4d6d, #7b2ff7); }
h1 { margin: 0; font-size: 26px; }
p { margin: 6px 0 0; font-size: 17px; font-weight: 600; }
</style>
</head>
<body>
<div class="app">${landed ? `A music app's web page, opened by: ${landed}` : "The sender's music app's page"}</div>
<div class="cover"></div>
<h1>Blade Runner Blues</h1>
<p>Vangelis</p>
</body>
</html>
`;

const answer = (request) => {
  const asked = new URL(request.url, "http://localhost");
  switch (asked.pathname) {
    case "/song": {
      const landed = asked.searchParams.get("landed");
      if (landed) keep({ who: "helper", what: "the web page was loaded", landed });
      return { html: page(landed?.replace(/[^a-z0-9 -]/gi, "")) };
    }
    case "/note":
      keep(Object.fromEntries(asked.searchParams));
      return "ok";
    case "/window": {
      const name = (asked.searchParams.get("name") ?? "moment").replace(/[^a-z0-9-]/gi, "-");
      const now = Date.now();
      const from = stamp(now - 1000 * Number(asked.searchParams.get("before") ?? 6));
      const to = stamp(now + 1000 * Number(asked.searchParams.get("after") ?? 2));
      appendFileSync(`${out}/windows.txt`, `${name}\t${from}\t${to}\n`);
      return "ok";
    }
    case "/mode":
      if (asked.searchParams.has("set")) {
        mode = asked.searchParams.get("set");
        keep({ who: "helper", what: "mode set", mode });
      }
      return mode;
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

const keep = (entry) => {
  const line = JSON.stringify({ at: Number(((Date.now() - started) / 1000).toFixed(2)), mode, ...entry });
  appendFileSync(`${out}/notes.jsonl`, `${line}\n`);
  console.log(line);
};

createServer((request, response) => {
  const said = answer(request);
  if (said !== null && typeof said === "object") {
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
    response.end(said.html);
    return;
  }
  response.writeHead(said === null ? 404 : 200, { "Content-Type": "text/plain" });
  response.end(said ?? "no such thing");
}).listen(Number(port), () => console.log(`helper at http://localhost:${port}`));
