// PROTOTYPE for #390, never merged. Safari on a Mac runner with the throwaway extension in it: added as a temporary
// extension, allowed, then driven from outside. Maps and Music, which come with macOS, take https links, so they stand
// for the Saved music app's Mac app; the stand-in takes a music app's own scheme.
// usage: node safari.mjs <out folder> <certificates folder> [regex of cases]
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { build } from "./build.mjs";
import { startHelper } from "./helper.mjs";

const [outGiven, certificates, only = "."] = process.argv.slice(2);
const out = resolve(outGiven);
mkdirSync(out, { recursive: true });
const MAPS = "https://maps.apple.com/?q=Berlin";
const MUSIC = "https://music.apple.com/de/album/never-gonna-give-you-up/1559885420?i=1559885421";
const { notes } = startHelper(out, certificates, (c) => (c.startsWith("web") ? "https://song.saved.test/song/1?c=" + c : c.includes("music") ? MUSIC : MAPS));
const extension = join(process.env.RUNNER_TEMP, "extension-safari");
build("safari", extension, MAPS);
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
const tab = () => script('tell application "Safari" to get URL of current tab of window 1');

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
console.log(run("sudo", "dscl", ".", "-passwd", "/Users/runner", "prototype390"));
run("defaults", "write", "com.apple.Safari", "IncludeDevelopMenu", "-bool", "true");
run("defaults", "write", "com.apple.Safari.SandboxBroker", "ShowDevelopMenu", "-bool", "true");
await did("a-page-before", () => run("open", "-a", "Safari", "https://open.sender.test/track/1?c=before"), 9000);
await did("settings", () => script('tell application "System Events" to keystroke "," using command down'), 4000);
await did("developer", () => ax("press", "Safari", "^Developer$"));
await did("allow-unsigned", () => ax("press", "Safari", "^Allow unsigned extensions$"));
await did("password", () => type("prototype390"), 800);
await did("password-entered", () => enter(), 3500);
await did("add-temporary", () => ax("press", "Safari", "^Add Temporary Extension"), 3500);
await did("folder-asked", () => script('tell application "System Events" to keystroke "g" using {command down, shift down}'), 2000);
await did("folder-typed", () => type(extension), 1500);
await did("folder-found", () => enter(), 2500);
await did("folder-picked", () => enter(), 4000);
await did("password-again", () => (ax("dump", "Safari").includes("Password") ? (type("prototype390"), enter()) : "not asked"), 4000);
await did("extensions", () => ax("press", "Safari", "^Extensions$", "Button"), 3000);
await did("turn-on", () => ax("press", "Safari", "^(Enable |Turn on )?boppin", "CheckBox"), 3000);
await did("turn-on-answered", () => ax("press", "Safari", "^Turn On$", "Button"), 2500);
await did("every-website", () => ax("press", "Safari", "(?i)always allow on every website|edit websites", "Button"), 3000);
await did("every-website-answered", () => ax("press", "Safari", "(?i)^always allow on every website", "Button"), 3000);
await did("settings-closed", () => script('tell application "System Events" to keystroke "w" using command down'), 1500);

const results = [];
const test = async (c, path, more = {}, { origin = "https://open.sender.test", watch = 6500, then = [], typed = false } = {}) => {
  if (!new RegExp(only).test(c)) return;
  console.log("::group::" + c);
  const folder = join(out, c);
  mkdirSync(folder, { recursive: true });
  const facts = { case: c, steps: [] };
  for (const app of ["Maps", "Music", "standin"]) run("pkill", "-x", app);
  script('tell application "Safari" to close (every tab of window 1 whose index > 1)');
  script('tell application "Safari" to set URL of current tab of window 1 to "about:blank"');
  await sleep(1200);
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
const known = (to, more = {}) => ({ how: "known", to, ...more });

await test("none", "/track/1", {}, { then: ["boppin"] });
await test("web-known-start", "/track/1", known("https://song.saved.test/song/1?c=web-known-start"));
await test("web-own-start", "/track/1", { how: "own", wait: 1500 });
await test("web-own-href", "/track/1", { how: "own", wait: 1500, by: "href" }, { then: ["(?i)^(go )?back$|previous page"] });
await test("maps-itself", MAPS);
await test("music-itself", MUSIC);
await test("known-start", "/track/1", known(MAPS));
await test("known-load", "/track/1", known(MAPS, { at: "load" }));
await test("known-typed", "/track/1", known(MAPS, { at: "load" }), { typed: true });
await test("own-start", "/track/1", { how: "own", wait: 1500 });
await test("own-tabs", "/track/1", { how: "own", wait: 1500, by: "tabs" });
await test("page-own-script", "/track/1", { own: MAPS });
await test("page-tapped", "/track/1", { tap: MAPS }, { then: ["^Open the link$"] });
await test("rule-direct", "/direct/1");
await test("rule-boppin-no-cookie", "/bounced/1", { wait: 1500 });
await test("settings", "https://go.boppin-like.test/settings?c=settings");
await test("rule-boppin", "/bounced/1", { wait: 1500 });
await test("web-rule-boppin", "/bounced/1", { wait: 1500 });
await test("content-boppin", "/track/1", { how: "via-boppin", wait: 1500 });
await test("mine", "/track/1", { how: "mine", wait: 1500 });
await test("music-known-load", "/track/1", known(MUSIC, { at: "load" }), { watch: 10000 });
await test("music-own-start", "/track/1", { how: "own", wait: 1500 }, { watch: 10000 });
await test("music-content-boppin", "/track/1", { how: "via-boppin", wait: 1500 }, { watch: 10000 });
await test("music-tapped", "/track/1", { tap: MUSIC }, { then: ["^Open the link$"] });
const CANCEL = "^Cancel$", ALLOW = "^(Allow|Open)$";
await test("scheme-content", "/track/1", known("standin-music://song/1"), { then: [CANCEL] });
await test("scheme-content-load", "/track/1", known("standin-music://song/2", { at: "load" }), { then: [ALLOW] });
await test("scheme-content-again", "/track/1", known("standin-music://song/3", { at: "load" }), { then: [ALLOW] });
await test("scheme-tabs", "/track/1", known("standin-music://song/4", { by: "tabs" }), { then: [ALLOW] });
await test("scheme-page-own-script", "/track/1", { own: "standin-music://song/5" }, { then: [CANCEL] });
await test("scheme-missing", "/track/1", known("nothere-music://song/6", { at: "load" }));
process.exit(0);
