// PROTOTYPE for #244, never merged. Runs on the Mac beside the simulator while the UI test shares to boppin's
// entries and the stand-ins. It serves the page Safari shares from, keeps what the test and the extensions tell it
// (marks.jsonl, received.jsonl, seen.jsonl), and holds a question of the test's until a step has happened.
//
// usage: node tools/prototype-own-entries/helper.mjs <port> <out folder>
import { appendFileSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";

const [port, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });

let run = "none";
let steps = [];
let waiting = [];

const now = () => Number((Date.now() / 1000).toFixed(3));
const keep = (file, entry) => {
  const line = JSON.stringify({ run, heard: now(), ...entry });
  appendFileSync(`${out}/${file}`, `${line}\n`);
  console.log(line.length > 400 ? `${line.slice(0, 400)}…` : line);
};

const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Blade Runner Blues</title>
<style>
html, body { margin: 0; min-height: 100%; }
body { font-family: system-ui, sans-serif; color: #1b1035; background: #f3efe6; padding: 28px 28px 420px; box-sizing: border-box; }
.app { font-size: 13px; letter-spacing: .12em; text-transform: uppercase; font-weight: 700; }
.cover { margin: 22px 0; aspect-ratio: 1; border-radius: 18px; background: conic-gradient(from 40deg, #7b2ff7, #1fb6ff, #17c964, #ffd23f, #ff4d6d, #7b2ff7); }
h1 { margin: 0; font-size: 26px; }
p { margin: 6px 0 0; font-size: 17px; font-weight: 600; }
</style>
</head>
<body>
<div class="app">Music app</div>
<div class="cover"></div>
<h1>Blade Runner Blues</h1>
<p>Vangelis</p>
</body>
</html>
`;

const bodyOf = async (request) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
};

const parsed = (body) => {
  try {
    return JSON.parse(body);
  } catch {
    return { unread: body };
  }
};

const answer = async (request) => {
  const asked = new URL(request.url, "http://localhost");
  const value = (name) => asked.searchParams.get(name) ?? "";
  switch (asked.pathname) {
    case "/song":
      return { html: page };
    case "/run":
      run = value("name");
      steps = [];
      keep("marks.jsonl", { step: "run" });
      return "ok";
    case "/mark": {
      const step = value("step");
      steps.push(step);
      keep("marks.jsonl", Object.fromEntries(asked.searchParams));
      waiting = waiting.filter((one) => {
        if (one.step !== step) return true;
        one.heard("seen");
        return false;
      });
      return "ok";
    }
    // Held until the step has happened in this run, or the seconds are up.
    case "/wait": {
      const step = value("step");
      if (steps.includes(step)) return "seen";
      return new Promise((resolve) => {
        waiting.push({ step, heard: resolve });
        setTimeout(() => resolve("timeout"), Number(value("seconds") || 20) * 1000);
      });
    }
    // What a stand-in's share extension was handed.
    case "/diagnostics":
      keep("received.jsonl", { who: value("who"), ...parsed(await bodyOf(request)) });
      return "ok";
    // What the test saw on screen at one moment: every labelled element and its place.
    case "/seen":
      keep("seen.jsonl", { moment: value("moment"), ...parsed(await bodyOf(request)) });
      return "ok";
    default:
      return null;
  }
};

createServer((request, response) => {
  answer(request).then(
    (said) => {
      if (said !== null && typeof said === "object") {
        response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
        response.end(said.html);
        return;
      }
      response.writeHead(said === null ? 404 : 200, { "Content-Type": "text/plain" });
      response.end(said ?? "no such thing");
    },
    (error) => {
      console.log(`failed ${request.url}: ${error}`);
      response.writeHead(500);
      response.end();
    },
  );
}).listen(Number(port), () => console.log(`helper at http://localhost:${port}`));
