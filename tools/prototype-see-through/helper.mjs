// PROTOTYPE for #242, never merged. Runs on the Mac beside the simulator while the UI test shares to the
// throwaway extensions. It serves the page Safari shares from, loud enough to be told from a white sheet when it
// shows through; keeps what the test and the extensions tell it (marks.jsonl, diagnostics.jsonl); records one
// clip per run; and switches the simulator between light and dark.
//
// usage: node tools/prototype-see-through/helper.mjs <port> <simulator udid> <out folder>
import { execFile, spawn } from "node:child_process";
import { appendFileSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";

const [port, udid, out] = process.argv.slice(2);
mkdirSync(`${out}/clips`, { recursive: true });

let run = "none";
let recorder = null;
const fullScreen = new Set();
let detailed = null;

const now = () => Number((Date.now() / 1000).toFixed(3));
const keep = (file, entry) => {
  const line = JSON.stringify({ run, heard: now(), ...entry });
  appendFileSync(`${out}/${file}`, `${line}\n`);
  console.log(line);
};

// Stands in for a music app's song page. Stripes and a saturated cover: a sheet that comes up white or black
// instead of see-through hides them, and no screenshot leaves a doubt.
const page = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Blade Runner Blues</title>
<style>
html, body { margin: 0; min-height: 100%; }
body { font-family: system-ui, sans-serif; color: #1b1035; background: repeating-linear-gradient(135deg, #ffd23f 0 44px, #ff7a59 44px 88px); padding: 28px 28px 420px; box-sizing: border-box; }
.app { font-size: 13px; letter-spacing: .12em; text-transform: uppercase; font-weight: 700; }
.cover { margin: 22px 0; aspect-ratio: 1; border-radius: 18px; background: conic-gradient(from 40deg, #7b2ff7, #1fb6ff, #17c964, #ffd23f, #ff4d6d, #7b2ff7); }
h1 { margin: 0; font-size: 26px; }
p { margin: 6px 0 0; font-size: 17px; font-weight: 600; }
.rows { margin-top: 26px; display: grid; gap: 14px; }
.rows div { height: 46px; border-radius: 12px; background: #1b1035; opacity: .85; }
</style>
</head>
<body>
<div class="app">Music app</div>
<div class="cover"></div>
<h1>Blade Runner Blues</h1>
<p>Vangelis</p>
<div class="rows"><div></div><div></div><div></div><div></div><div></div><div></div></div>
</body>
</html>
`;

// simctl says "Recording started" once frames are kept; a clip asked for before that would miss its start.
const startRecording = (name) =>
  new Promise((resolve) => {
    const recording = spawn("xcrun", ["simctl", "io", udid, "recordVideo", "--codec=h264", "--force", `${out}/clips/${name}.mp4`]);
    recorder = recording;
    let said = "";
    const hear = (chunk) => {
      said += chunk;
      if (said.includes("Recording started")) resolve("started");
    };
    recording.once("error", (error) => {
      console.log(`no recorder for ${name}: ${error}`);
      if (recorder === recording) recorder = null;
      resolve("no recorder");
    });
    recording.stdout.on("data", hear);
    recording.stderr.on("data", hear);
    recording.once("exit", () => {
      console.log(`recorder for ${name} ended: ${said.trim()}`);
      if (recorder === recording) recorder = null;
      resolve("ended");
    });
    setTimeout(() => resolve("not heard"), 10_000);
  });

// SIGINT, so simctl finishes the file instead of leaving it unplayable.
const stopRecording = () =>
  new Promise((resolve) => {
    if (!recorder) return resolve("none");
    const recording = recorder;
    recorder = null;
    recording.once("exit", () => resolve("stopped"));
    recording.kill("SIGINT");
    setTimeout(() => resolve("not stopped"), 15_000);
  });

const appearance = (to) =>
  new Promise((resolve) => {
    execFile("xcrun", ["simctl", "ui", udid, "appearance", to === "dark" ? "dark" : "light"], (error) => resolve(error ? `failed: ${error.message}` : to));
  });

const bodyOf = async (request) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  return Buffer.concat(chunks).toString("utf8");
};

const answer = async (request) => {
  const asked = new URL(request.url, "http://localhost");
  const value = (name) => asked.searchParams.get(name) ?? "";
  switch (asked.pathname) {
    case "/song":
      return { html: page };
    case "/run":
      run = value("name");
      keep("marks.jsonl", { step: "run" });
      return "ok";
    case "/mark":
      keep("marks.jsonl", { step: value("step"), variant: value("variant"), at: Number(value("at")) });
      return "ok";
    case "/diagnostics": {
      const body = await bodyOf(request);
      let said;
      try {
        said = JSON.parse(body);
      } catch {
        said = { unread: body };
      }
      keep("diagnostics.jsonl", { variant: value("variant"), ...said });
      if (said.view !== undefined && said.view === said.screen) fullScreen.add(value("variant"));
      return "ok";
    }
    // Whether a variant's detail runs are worth their minutes: the action's always, and those of the first
    // share entry that told of a view as large as the screen.
    case "/detail": {
      const variant = value("variant");
      if (variant !== "action" && fullScreen.has(variant) && detailed === null) detailed = variant;
      const said = variant === "action" || detailed === variant ? "yes" : fullScreen.has(variant) ? `${detailed} has it` : "not full screen";
      keep("marks.jsonl", { step: "detail", variant, said, at: now() });
      return said;
    }
    case "/record/start": {
      await stopRecording();
      const said = await startRecording(value("name"));
      keep("marks.jsonl", { step: "recording", said, at: now() });
      return said;
    }
    case "/record/stop": {
      const said = await stopRecording();
      keep("marks.jsonl", { step: "recording-stopped", said, at: now() });
      return said;
    }
    case "/appearance": {
      const said = await appearance(value("to"));
      keep("marks.jsonl", { step: "appearance", said, at: now() });
      return said;
    }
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
}).listen(Number(port), () => console.log(`helper at http://localhost:${port} for ${udid}`));
