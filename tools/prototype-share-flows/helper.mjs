// PROTOTYPE for #235, never merged. Runs on the Mac beside the simulator while the UI test compares the two
// flows of Share boppin link. The test, the boppin app and the two actions tell it when each step happened;
// it keeps them in marks.jsonl, records one clip per run, and ends the boppin app's processes before a cold run.
//
// usage: node tools/prototype-share-flows/helper.mjs <port> <simulator udid> <out folder>
import { execFile, spawn } from "node:child_process";
import { appendFileSync, mkdirSync } from "node:fs";
import { createServer } from "node:http";

const [port, udid, out] = process.argv.slice(2);
mkdirSync(`${out}/clips`, { recursive: true });

let run = "none";
let recorder = null;

const now = () => Date.now() / 1000;
const keep = (mark) => {
  const line = JSON.stringify({ run, heard: Number(now().toFixed(3)), ...mark });
  appendFileSync(`${out}/marks.jsonl`, `${line}\n`);
  console.log(line);
};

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

// A simulator's processes are the Mac's own: the boppin app and its extensions, by their place in Boppin.app.
const endBoppin = () =>
  new Promise((resolve) => {
    execFile("pkill", ["-9", "-f", "/Boppin\\.app/(Boppin|PlugIns/)"], (error) => resolve(error ? "none running" : "ended"));
  });

const answer = async (request) => {
  const asked = new URL(request.url, "http://localhost");
  const value = (name) => asked.searchParams.get(name) ?? "";
  switch (asked.pathname) {
    case "/run":
      run = value("name");
      keep({ step: "run" });
      return "ok";
    case "/mark":
      keep({ step: value("step"), at: Number(value("at")), pid: Number(value("pid")) });
      return "ok";
    case "/record/start": {
      await stopRecording();
      const said = await startRecording(value("name"));
      keep({ step: "recording", said, at: Number(now().toFixed(3)) });
      return said;
    }
    case "/record/stop": {
      const said = await stopRecording();
      keep({ step: "recording-stopped", said, at: Number(now().toFixed(3)) });
      return said;
    }
    case "/kill": {
      const said = await endBoppin();
      keep({ step: "boppin-ended", said, at: Number(now().toFixed(3)) });
      return said;
    }
    default:
      return null;
  }
};

createServer((request, response) => {
  answer(request).then(
    (said) => {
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
