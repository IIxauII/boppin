// PROTOTYPE for #387, never merged. Runs on the Mac beside the simulator. It serves the stand-in music app's web page
// (/song, whose address tells boppin's Safari extension what to do), a page with a link to tap (/start), a 302 to
// any address (/bounce, standing for a boppin.de address the tab goes through), and keeps what the tests, the
// extension and the apps tell it (notes.jsonl, in the order heard). A test also names moments (windows.txt) whose
// seconds run.sh cuts out of everything the simulator logged.
//
// usage: node tools/prototype-safari-extension/helper.mjs <port> <out folder>
import { appendFileSync, mkdirSync } from "node:fs";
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

const keep = (entry) => {
  const line = JSON.stringify({ at: Number(((Date.now() - started) / 1000).toFixed(2)), ...entry });
  appendFileSync(`${out}/notes.jsonl`, `${line}\n`);
  console.log(line);
};

createServer((request, response) => {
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
