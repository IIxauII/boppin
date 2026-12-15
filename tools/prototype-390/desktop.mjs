// PROTOTYPE for #390, never merged. Drives Chrome, Edge and Firefox on a Windows or a Mac runner from outside, with the
// throwaway extension in them, and writes down what each case shows.
// usage: node desktop.mjs <chrome|edge|firefox> <out folder> <certificates folder> [regex of cases]
import { execFileSync, spawn } from "node:child_process";
import { createWriteStream, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { createInterface } from "node:readline";
import { build } from "./build.mjs";
import { startHelper } from "./helper.mjs";
import { marionette } from "./marionette.mjs";

const [which, outGiven, certificates, only = "."] = process.argv.slice(2);
const out = resolve(outGiven);
const mac = process.platform === "darwin";
mkdirSync(out, { recursive: true });
const { notes, keep } = startHelper(out, certificates);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const here = import.meta.dirname;

const programs = {
  chrome: { win: ["C:/Program Files/Google/Chrome/Application/chrome.exe"], mac: "Google Chrome", process: "chrome" },
  edge: { win: ["C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"], mac: "Microsoft Edge", process: "msedge" },
  firefox: { win: ["C:/Program Files/Mozilla Firefox/firefox.exe"], mac: "Firefox", process: "firefox" },
};
const program = programs[which];
const binary = mac ? "/Applications/" + program.mac + ".app/Contents/MacOS/" + (which === "firefox" ? "firefox" : program.mac) : program.win[0];
const profile = join(process.env.RUNNER_TEMP ?? tmpdir(), "profile-" + which);
mkdirSync(profile, { recursive: true });
const extension = join(process.env.RUNNER_TEMP ?? tmpdir(), "extension-" + which);
build(which === "firefox" ? "firefox" : "chromium", extension);

// The desktop: pictures, the browser's own windows, keys.
const ui = (() => {
  if (mac) {
    const ax = join(process.env.RUNNER_TEMP, "ax");
    const run = (file, args) => {
      try {
        return execFileSync(file, args, { encoding: "utf8", timeout: 60000, maxBuffer: 1 << 26 }).trim();
      } catch (wrong) {
        return "wrong: " + String(wrong.message).slice(0, 300);
      }
    };
    return {
      shot: async (path) => run("screencapture", ["-x", path]),
      dump: async (name = program.mac) => run(ax, ["dump", name]),
      press: async (pattern, name = program.mac) => run(ax, ["click", name, pattern]),
      click: async (x, y) => run(ax, ["at", String(x), String(y)]),
      front: async () => run(ax, ["front"]),
      endStandIn: () => run("pkill", ["-f", "Stand-in music.app"]),
      end: () => {},
    };
  }
  const shell = spawn("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(here, "ui.ps1")], { stdio: ["pipe", "pipe", "inherit"] });
  const lines = createInterface({ input: shell.stdout });
  const waiting = [];
  lines.on("line", (line) => waiting.shift()?.(line));
  const ask = (command, process = "", argument = "") => Promise.race([
    new Promise((done) => {
      waiting.push((line) => {
        try {
          const said = JSON.parse(line);
          done(said.said ?? "wrong: " + said.wrong);
        } catch {
          done(line);
        }
      });
      shell.stdin.write([command, process, argument].join("|") + "\n");
    }),
    sleep(90000).then(() => "wrong: no answer"),
  ]);
  return {
    shot: (path) => ask("shot", "", path.replaceAll("/", "\\")),
    dump: async (name = program.process) => (await ask("dump", name)).replaceAll("~~", "\n"),
    press: (pattern, name = program.process) => ask("clickname", name, pattern),
    click: (x, y) => ask("click", "", x + " " + y),
    front: () => ask("front"),
    endStandIn: () => {
      try {
        execFileSync("taskkill", ["/F", "/IM", "StandinMusic.exe"], { stdio: "ignore" });
      } catch {
        // None runs.
      }
    },
    end: () => shell.kill(),
  };
})();

const startChromium = async () => {
  const child = spawn(binary, ["--enable-logging=stderr", "--user-data-dir=" + profile, "--remote-debugging-pipe", "--enable-unsafe-extension-debugging", "--no-first-run", "--no-default-browser-check", "--window-size=1000,700", "--window-position=10,30", "about:blank"], { stdio: ["ignore", "pipe", "pipe", "pipe", "pipe"] });
  child.stderr.pipe(createWriteStream(join(out, "browser.log"), { flags: "a" }));
  let buffered = "";
  let last = 0;
  const asked = new Map();
  child.stdio[4].on("data", (data) => {
    buffered += data;
    const parts = buffered.split("\0");
    buffered = parts.pop();
    for (const part of parts) {
      const said = JSON.parse(part);
      if (said.id) {
        const { done, fail } = asked.get(said.id) ?? {};
        asked.delete(said.id);
        if (said.error) fail?.(new Error(said.error.message));
        else done?.(said.result);
      }
    }
  });
  const send = (method, params = {}, sessionId) => new Promise((done, fail) => {
    const id = ++last;
    asked.set(id, { done, fail });
    child.stdio[3].write(JSON.stringify({ id, method, params, ...(sessionId && { sessionId }) }) + "\0");
    setTimeout(() => asked.delete(id) && fail(new Error(method + ": no answer")), 20000);
  });
  const version = (await send("Browser.getVersion")).product;
  await sleep(3000);
  const { id } = await send("Extensions.loadUnpacked", { path: extension });
  const pages = async () => (await send("Target.getTargets")).targetInfos.filter((target) => target.type === "page");
  return {
    version, id,
    tabs: async () => (await pages()).map((target) => target.url),
    fresh: async () => {
      await send("Target.createTarget", { url: "about:blank" });
      const all = await pages();
      const keepOne = all.find((target) => target.url === "about:blank");
      for (const target of all) if (target !== keepOne) await send("Target.closeTarget", { targetId: target.targetId }).catch(() => {});
    },
    history: async () => {
      const target = (await pages()).find((t) => t.url !== "about:blank");
      if (!target) return [];
      const { sessionId } = await send("Target.attachToTarget", { targetId: target.targetId, flatten: true });
      const { entries, currentIndex } = await send("Page.getNavigationHistory", {}, sessionId);
      await send("Target.detachFromTarget", { sessionId });
      return entries.map((entry, i) => (i === currentIndex ? "* " : "") + entry.url);
    },
    end: async () => {
      const gone = new Promise((done) => child.once("exit", done));
      await Promise.race([send("Browser.close").catch(() => {}), sleep(3000)]);
      await Promise.race([gone, sleep(10000)]);
      child.kill();
    },
  };
};

const startFirefox = async () => {
  const prefs = {
    "remote.prefs.recommended": false, "marionette.port": 2828, "security.enterprise_roots.enabled": true,
    "browser.shell.checkDefaultBrowser": false, "browser.aboutwelcome.enabled": false, "browser.preonboarding.enabled": false,
    "browser.startup.homepage_override.mstone": "ignore", "datareporting.policy.dataSubmissionEnabled": false, "browser.startup.page": 0,
    "termsofuse.bypassNotification": true, "app.update.disabledForTesting": true, "browser.sessionstore.resume_from_crash": false,
  };
  writeFileSync(join(profile, "user.js"), Object.entries(prefs).map(([name, value]) => "user_pref(" + JSON.stringify(name) + ", " + JSON.stringify(value) + ");").join("\n"));
  const child = spawn(binary, ["-profile", profile, "-marionette", "-remote-allow-system-access", "about:blank"], { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: "1" } });
  child.stderr.pipe(createWriteStream(join(out, "browser.log"), { flags: "a" }));
  const { send, end } = await marionette();
  const session = await send("WebDriver:NewSession", { acceptInsecureCerts: true });
  const { value: id } = await send("Addon:Install", { path: mac ? extension : extension.replaceAll("/", "\\"), temporary: true });
  await send("Marionette:SetContext", { value: "chrome" });
  const script = async (text) => (await send("WebDriver:ExecuteScript", { script: text, args: [] })).value;
  return {
    version: "Firefox/" + session.capabilities.browserVersion, id, script,
    tabs: () => script("return gBrowser.tabs.map((tab) => tab.linkedBrowser.currentURI.spec)"),
    fresh: () => script("while (gBrowser.tabs.length > 1) gBrowser.removeTab(gBrowser.tabs[gBrowser.tabs.length - 1], { animate: false, skipPermitUnload: true }); return gBrowser.tabs.length"),
    history: () => script("const h = gBrowser.selectedBrowser.browsingContext.sessionHistory; if (!h) return []; return Array.from({ length: h.count }, (_, i) => (i === h.index ? '* ' : '') + h.getEntryAtIndex(i).URI.spec)"),
    end: async () => {
      const gone = new Promise((done) => child.once("exit", done));
      await send("Marionette:Quit", { flags: ["eForceQuit"] }).catch((wrong) => console.log("quit:", String(wrong)));
      await Promise.race([gone, sleep(15000)]);
      end();
      child.kill();
      await sleep(2000);
    },
  };
};

const results = [];
const save = () => writeFileSync(join(out, "results.json"), JSON.stringify(results, null, 1));
const start = async () => {
  const started = await (which === "firefox" ? startFirefox() : startChromium());
  console.log(which, started.version, "extension", started.id);
  await sleep(2500);
  return started;
};
let browser = await start();
await ui.shot(join(out, "ready.png"));
writeFileSync(join(out, "ready.txt"), await ui.dump());

// As another app on the computer opens a link.
const open = (url) => {
  if (mac) execFileSync("open", ["-a", program.mac, url]);
  else spawn(binary, [...(which === "firefox" ? ["-profile", profile] : ["--user-data-dir=" + profile]), url], { stdio: "ignore", detached: true }).unref();
};

const sender = "https://open.sender.test";
const second = "https://play.second-sender.test";
const player = (c) => "https://song.saved.test/song/1?c=" + c;

// One case: the sender's link is opened, then pictures until nothing more comes; then each step of "then".
const run = async (c, path, more = {}, { origin = sender, watch = 5500, then = [], dialog = false, restart = false, click = false } = {}) => {
  if (!new RegExp(only).test(c)) return;
  console.log("::group::" + c);
  const folder = join(out, c);
  mkdirSync(folder, { recursive: true });
  const facts = { case: c, steps: [] };
  try {
    ui.endStandIn();
    if (restart) {
      await browser.end();
      browser = await start();
    }
    if (click) {
      // A person's own click on the page that is open, before the next link comes.
      facts.clicked = await ui.click(400, 560);
      await sleep(500);
    }
    await browser.fresh();
    await sleep(800);
    const from = notes.length;
    const began = Date.now();
    const url = path.startsWith("http") ? path : origin + path + "?" + new URLSearchParams({ c, ...more });
    facts.url = url;
    open(url);
    const look = async (name, dump) => {
      await ui.shot(join(folder, name + ".png"));
      const step = { name, at: Date.now() - began, tabs: await browser.tabs().catch((wrong) => String(wrong)), front: await ui.front() };
      if (dump) writeFileSync(join(folder, name + ".txt"), await ui.dump());
      facts.steps.push(step);
    };
    for (let i = 1; Date.now() - began < watch; i++) {
      await look("1-" + i, false);
      await sleep(250);
    }
    await look("2-settled", dialog);
    facts.history = await browser.history().catch((wrong) => String(wrong));
    for (const [i, step] of then.entries()) {
      const name = 3 + i + "-" + step.replace(/[^a-z]+/gi, "-").slice(0, 24);
      const did = await ui.press(step === "back" ? "^Back$" : step);
      facts.steps.push({ did: step, said: did });
      await sleep(1500);
      // Firefox keeps its button grey until its window has been in front for a moment: a person clicks again.
      if (step === OPEN && /^clicked/.test(did) && !notes.slice(from).some((note) => note.who === "stand-in music app")) facts.steps.push({ did: step + " once more", said: await ui.press(step) });
      await sleep(2500);
      await look(name, dialog || step !== "back");
    }
    facts.notes = notes.slice(from).map((note) => ({ after: note.heard - began, ...note, ...(note.ms && { ms: Number(note.ms) - began }) })).map(({ heard, ...note }) => note);
    const when = (who, what) => facts.notes.find((note) => note.who === who && note.what === what)?.ms;
    facts.times = { asked: when("sender's page", "started"), painted: when("sender's page", "first-paint") ?? when("sender's page", "first-contentful-paint"), sent: when("content script", "sends the tab on"), went: when("sender's page", "went"), shown: when("Saved music app's page", "first-paint") ?? when("Saved music app's page", "first-contentful-paint") };
  } catch (wrong) {
    facts.wrong = String(wrong.stack ?? wrong);
  }
  results.push(facts);
  save();
  console.log(JSON.stringify(facts, null, 1).slice(0, 9000));
  console.log("::endgroup::");
};

const scheme = (n) => "standin-music://song/" + n;
const OPEN = "^(Open( Stand.in music)?|Open Link|Open .*link)$";
const ALWAYS = "^Always allow";
const CANCEL = "^Cancel$";

// To the web player.
await run("web-none", "/track/1");
await run("web-known-start", "/track/1", { how: "known", to: player("web-known-start") }, { then: ["back"] });
await run("web-known-load", "/track/1", { how: "known", at: "load", to: player("web-known-load") });
await run("web-own-start", "/track/1", { how: "own", wait: 1500 }, { watch: 7000, then: ["back"] });
await run("web-own-other", "/track/1", { how: "own", wait: 1500, pick: "other" }, { watch: 7000 });
await run("web-own-href", "/track/1", { how: "own", wait: 1500, by: "href", pick: "saved" }, { watch: 7000, then: ["back", "back"] });
await run("web-own-tabs", "/track/1", { how: "own", wait: 1500, by: "tabs" }, { watch: 7000, then: ["back"] });
await run("web-own-fast", "/track/1", { how: "own", wait: 300 });
await run("web-rule-direct", "/direct/1");
await run("web-rule-boppin-no-cookie", "/bounced/1", { wait: 1500 }, { watch: 7000 });
await run("web-mine-no-cookie", "/track/1", { how: "mine", wait: 300 });
await run("settings", "https://go.boppin-like.test/settings?c=settings", {}, { watch: 3000 });
await run("web-rule-boppin", "/bounced/1", { wait: 1500 }, { watch: 7000, then: ["back"] });
await run("web-content-boppin", "/track/1", { how: "via-boppin", wait: 1500 }, { watch: 7000, then: ["back"] });
await run("web-mine", "/track/1", { how: "mine", wait: 1500 }, { watch: 7000 });

// To the desktop app. Whether the browser was just started, and whether the person clicked in it since the last such
// link, may decide, so each case says both.
const to = (n, more = {}) => ({ how: "known", to: scheme(n), ...more });
const asks = { dialog: true };
const first = { ...asks, restart: true };
await run("app-missing-content", "/track/1", { how: "known", to: "nothere-music://song/1" }, first);
await run("app-missing-tabs", "/track/1", { how: "known", by: "tabs", to: "nothere-music://song/1" }, asks);
await run("app-page-own-script", "/track/1", { own: scheme(1) }, { ...first, then: [CANCEL] });
await run("app-content-start", "/track/1", to(2), { ...first, then: [CANCEL] });
await run("app-content-start-again", "/track/1", to(3), { ...asks, then: [CANCEL] });
await run("app-content-start-clicked", "/track/1", to(4), { ...asks, click: true, then: [CANCEL] });
await run("app-content-load", "/track/1", to(5, { at: "load" }), { ...first, then: [CANCEL] });
await run("app-content-load-clicked", "/track/1", to(6, { at: "load" }), { ...asks, click: true, then: [OPEN] });
await run("app-content-open-again", "/track/1", to(7, { at: "load" }), { ...first, then: [OPEN] });
await run("app-tabs-cancel", "/track/1", to(14, { by: "tabs" }), { ...first, then: [CANCEL] });
await run("app-tabs-again", "/track/1", to(15, { by: "tabs" }), { ...asks, then: [OPEN] });
await run("app-content-always", "/track/1", to(8, { at: "load" }), { ...first, then: [ALWAYS, OPEN] });
await run("app-content-after-always", "/track/1", to(9, { at: "load" }), asks);
await run("app-content-after-always-clicked", "/track/1", to(10, { at: "load" }), { ...asks, click: true });
await run("app-content-after-always-restarted", "/track/1", to(11, { at: "load" }), first);
await run("app-content-after-always-start", "/track/1", to(12), first);
await run("app-second-site-after-always", "/track/1", to(13, { at: "load" }), { ...first, origin: second, then: [CANCEL] });
await run("app-tabs-always", "/track/1", to(16, { by: "tabs" }), { ...asks, then: [ALWAYS, OPEN] });
await run("app-tabs-after-always", "/track/1", to(17, { by: "tabs" }), asks);
await run("app-tabs-after-always-again", "/track/1", to(18, { by: "tabs" }), asks);
await run("app-tabs-after-always-second-site", "/track/1", to(19, { by: "tabs" }), { ...asks, origin: second });

save();
ui.endStandIn();
await browser.end();
ui.end();
keep({ who: "driver", what: "done" });
process.exit(0);
