// PROTOTYPE for #390, never merged. Safari on a Mac runner, without the extension: Safari asks for the account's
// password before it takes an unsigned one, and a runner's account has none that is given out. So this shows the question
// itself, and what Safari does with the same navigations when a page or a redirect makes them. Maps and Music, which come
// with macOS, take https links, so they stand for the Saved music app's Mac app; the stand-in takes a music app's own scheme.
// usage: node safari.mjs <out folder> <certificates folder> [regex of cases]
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { startHelper } from "./helper.mjs";

const [outGiven, certificates, only = "."] = process.argv.slice(2);
const out = resolve(outGiven);
mkdirSync(out, { recursive: true });
const MAPS = "https://maps.apple.com/?q=Berlin";
const MUSIC = "https://music.apple.com/de/album/never-gonna-give-you-up/1559885420?i=1559885421";
const { notes } = startHelper(out, certificates, (c) => (c.startsWith("web") ? "https://song.saved.test/song/1?c=" + c : c.includes("music") ? MUSIC : MAPS));
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const run = (file, ...args) => {
  try {
    return execFileSync(file, args, { encoding: "utf8", timeout: 60000, maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "pipe"] }).trim();
  } catch (wrong) {
    return "wrong: " + String(wrong.stderr || wrong.message).slice(0, 300);
  }
};
const ax = (...args) => run(join(process.env.RUNNER_TEMP, "ax"), ...args);
const script = (text) => run("osascript", "-e", text);
const type = (text) => script('tell application "System Events" to keystroke ' + JSON.stringify(text));
const enter = () => script('tell application "System Events" to key code 36');
const look = (folder, name) => {
  run("screencapture", "-x", join(folder, name + ".png"));
  writeFileSync(join(folder, name + ".txt"), ax("dump", "Safari"));
};
const tab = () => ax("dump", "Safari").match(/AXTextField smart search field \| (.*) \[/)?.[1] ?? "none";

// Turning it on, each step kept.
const setup = join(out, "setup");
mkdirSync(setup, { recursive: true });
let step = 0;
const did = async (name, act, wait = 2500) => {
  const said = act ? await act() : "";
  await sleep(wait);
  look(setup, String(++step).padStart(2, "0") + "-" + name);
  console.log("setup", name, "->", said);
  return said;
};
run("defaults", "write", "com.apple.Safari", "IncludeDevelopMenu", "-bool", "true");
run("defaults", "write", "com.apple.Safari.SandboxBroker", "ShowDevelopMenu", "-bool", "true");
await did("a-page-before", () => run("open", "-a", "Safari", "https://open.sender.test/track/1?c=before"), 9000);
await did("settings", () => script('tell application "System Events" to keystroke "," using command down'), 4000);
await did("developer", () => ax("press", "Safari", "^Developer$"));
await did("add-temporary", () => ax("press", "Safari", "^Add Temporary Extension"), 4000);
run("pkill", "-x", "Safari");
await sleep(2000);

const results = [];
const test = async (c, path, more = {}, { origin = "https://open.sender.test", watch = 6500, then = [], typed = false } = {}) => {
  if (!new RegExp(only).test(c)) return;
  console.log("::group::" + c);
  const folder = join(out, c);
  mkdirSync(folder, { recursive: true });
  const facts = { case: c, steps: [] };
  for (const app of ["Maps", "Music", "standin"]) run("pkill", "-x", app);
  // A Safari just started for each case, with no window of the last one.
  run("pkill", "-x", "Safari");
  await sleep(1500);
  run("open", "-F", "-a", "Safari", "https://open.sender.test/start");
  await sleep(4000);
  const from = notes.length;
  const url = path.startsWith("http") ? path : origin + path + "?" + new URLSearchParams({ c, ...more });
  facts.url = url;
  const began = Date.now();
  const see = (name, dump) => {
    run("screencapture", "-x", join(folder, name + ".png"));
    if (dump) writeFileSync(join(folder, name + ".txt"), ax("dump", "Safari"));
    facts.steps.push({ name, at: Date.now() - began, front: ax("front"), tab: tab(), running: run("pgrep", "-lx", "Maps|Music|standin") });
  };
  if (typed) {
    run("open", "-a", "Safari");
    script('tell application "System Events" to keystroke "l" using command down');
    await sleep(700);
    type(url);
    enter();
  } else run("open", "-a", "Safari", url);
  for (let i = 1; Date.now() - began < watch; i++) {
    see("1-" + i, false);
    await sleep(200);
  }
  see("2-settled", true);
  for (const [i, press] of then.entries()) {
    facts.steps.push({ did: press, said: ax("press", "Safari", press) });
    await sleep(4000);
    see(3 + i + "-" + press.replace(/[^a-z]+/gi, "-").slice(0, 24), true);
  }
  facts.notes = notes.slice(from).map(({ heard, ...note }) => ({ after: heard - began, ...note, ...(note.ms && { ms: Number(note.ms) - began }) }));
  results.push(facts);
  writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 1));
  console.log(JSON.stringify({ ...facts, steps: facts.steps.filter((s) => s.did || /^[2-9]/.test(s.name)) }, null, 1).slice(0, 7000));
  console.log("::endgroup::");
};
const BOPPIN = "https://go.boppin-like.test";
const through = (c) => BOPPIN + "/open/https://open.sender.test/track/1?c=" + c + "&wait=1500";
await test("none", "/track/1");
await test("maps-itself", MAPS);
await test("music-itself", MUSIC, {}, { watch: 10000 });
await test("maps-typed", MAPS, {}, { typed: true });
await test("maps-page-own-script", "/track/1", { own: MAPS });
await test("maps-tapped", "/track/1", { tap: MAPS }, { then: ["^Open the link$"] });
await test("music-page-own-script", "/track/1", { own: MUSIC }, { watch: 10000 });
await test("music-tapped", "/track/1", { tap: MUSIC }, { then: ["^Open the link$"] });
await test("redirect-no-cookie", through("redirect-no-cookie"));
await test("settings", BOPPIN + "/settings?c=settings");
await test("maps-redirect", through("maps-redirect"));
await test("music-redirect", through("music-redirect"), {}, { watch: 10000 });
await test("web-redirect", through("web-redirect"));
const CANCEL = "^Cancel$", ALLOW = "^(Allow|Open)$";
await test("scheme-page-own-script", "/track/1", { own: "standin-music://song/1" }, { then: [CANCEL] });
await test("scheme-page-own-script-allowed", "/track/1", { own: "standin-music://song/2" }, { then: [ALLOW] });
await test("scheme-page-own-script-again", "/track/1", { own: "standin-music://song/3" }, { then: [ALLOW] });
await test("scheme-missing", "/track/1", { own: "nothere-music://song/4" });
process.exit(0);
