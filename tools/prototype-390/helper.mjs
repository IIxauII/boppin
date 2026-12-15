// PROTOTYPE for #390, never merged. Serves the sender's music app's page (/track, /direct, /bounced), the Saved music
// app's web player (/song), and the stand-in for boppin.de (/open, /settings, /api), whichever host is asked, and
// keeps what every part says, with its time (notes.jsonl).
// usage: node helper.mjs <out folder> [folder with key.pem and cert.pem]; with them https on 443, always http on 8787 and 8788.
import { appendFileSync, mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createServer as createSecure } from "node:https";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const safe = (text) => String(text).replace(/[&<>"]/g, (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[x]);

// Each page says when it was first painted and when it went: how long it showed.
const tells = (who) => "<script>{const c=new URLSearchParams(location.search).get('c')??'';const n=(what,ms,more={})=>fetch('/note?'+new URLSearchParams({who:" + JSON.stringify(who) + ",what,c,ms:String(Math.round(ms)),...more}),{keepalive:true}).catch(()=>{});" +
  "n('started',performance.timeOrigin,{history:String(history.length)});" +
  "try{new PerformanceObserver(l=>l.getEntries().forEach(e=>n(e.name,performance.timeOrigin+e.startTime))).observe({type:'paint',buffered:true})}catch{}" +
  "addEventListener('load',()=>n('loaded',Date.now()));addEventListener('pagehide',()=>n('went',Date.now()));addEventListener('pageshow',e=>{if(e.persisted)n('came back',Date.now())});}</script>";

const page = (who, title, body, colour) => "<!doctype html><html lang=en><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>" + safe(title) + "</title>" +
  "<style>body{font:17px system-ui,sans-serif;color:#1b1035;background:" + colour + ";margin:0;padding:32px}h1{margin:0 0 6px;font-size:30px}.cover{width:220px;height:220px;margin:18px 0;border-radius:16px;background:conic-gradient(from 40deg,#7b2ff7,#1fb6ff,#17c964,#ffd23f,#ff4d6d,#7b2ff7)}a{display:inline-block;padding:16px 22px;border-radius:12px;background:#1b1035;color:#fff;font-weight:700;text-decoration:none}</style>" +
  tells(who) + body + "</html>";

const hold = (ms) => new Promise((done) => setTimeout(done, Math.min(Number(ms) || 0, 20000)));
const cookie = (request) => /(?:^|; )saved-music-app=([^;]+)/.exec(request.headers.cookie ?? "")?.[1];

export const startHelper = (out, certificates, link = (c) => "https://song.saved.test/song/1?c=" + c) => {
  mkdirSync(out, { recursive: true });
  const notes = [];
  const keep = (entry) => {
    const whole = { heard: Date.now(), ...entry };
    notes.push(whole);
    appendFileSync(join(out, "notes.jsonl"), JSON.stringify(whole) + "\n");
  };
  const serve = async (request, response) => {
    const url = new URL(request.url, "http://" + request.headers.host);
    const p = url.searchParams;
    const c = p.get("c") ?? "";
    const first = "/" + url.pathname.split("/")[1];
    const send = (status, body, headers = {}) => {
      response.writeHead(status, { "Content-Type": "text/html; charset=utf-8", "Access-Control-Allow-Origin": "*", "Cache-Control": "no-store", ...headers });
      response.end(body);
    };
    if (first === "/note") {
      keep(Object.fromEntries(p));
      return send(204);
    }
    if (first !== "/favicon.ico") keep({ who: "helper", what: "asked for", host: request.headers.host, path: request.url.slice(0, 300), c, cookie: cookie(request) ?? "none", referer: request.headers.referer ?? "", site: request.headers["sec-fetch-site"] ?? "", user: request.headers["sec-fetch-user"] ?? "" });
    switch (first) {
      case "/track":
      case "/direct":
      case "/bounced": {
        const own = p.get("own") ? "<script>location.replace(" + JSON.stringify(p.get("own")) + ")</script>" : "";
        const tap = p.get("tap") ? "<p><a id=tap href=\"" + safe(p.get("tap")) + "\">Open the link</a></p>" : "";
        return send(200, page("sender's page", "Song on the sender's music app", "<h1>The sender's music app</h1><p>Never Gonna Give You Up" + tap + "<div class=cover></div>" + own, "#f3efe6"));
      }
      case "/song":
        return send(200, page("Saved music app's page", "Song on the Saved music app", "<h1>The Saved music app's web player</h1><p>Never Gonna Give You Up, " + safe(url.pathname), "#bfe8c8"));
      case "/open": {
        const inner = new URL(request.url.slice("/open/".length), "https://open.sender.test");
        const at = inner.searchParams.get("c") ?? "";
        await hold(inner.searchParams.get("wait"));
        const saved = cookie(request);
        keep({ who: "boppin.de stand-in", what: saved ? "answers 302" : "shows the Bop page", c: at, cookie: saved ?? "none" });
        return saved ? send(302, "", { Location: link(at) }) : send(200, page("boppin.de stand-in", "Bop page", "<h1>The boppin.de stand-in's Bop page</h1><p>No Saved music app here yet.", "#ffd9a8"));
      }
      case "/boppin.xpi":
        response.writeHead(200, { "Content-Type": "application/x-xpinstall" });
        return response.end(readFileSync(process.env.XPI));
      case "/settings":
        return send(200, page("boppin.de stand-in", "Settings", "<h1>The boppin.de stand-in: Saved music app picked</h1>", "#ffd9a8"), { "Set-Cookie": "saved-music-app=saved; Path=/; Max-Age=31536000; HttpOnly; Secure; SameSite=Lax" });
      case "/api": {
        await hold(p.get("wait"));
        const links = { saved: link(c), other: link(c).replace("/song/1", "/song/2") };
        const mine = cookie(request);
        return send(200, JSON.stringify(url.pathname === "/api/mine" ? { saved: mine ?? null, link: mine ? links[mine] : null } : { links }), { "Content-Type": "application/json" });
      }
      case "/links": {
        // A page inside Firefox with a link for each case, so that no other app opened the tab.
        const app = (c) => encodeURIComponent("https://example.com/song/1?c=" + c);
        const links = [
          ["app link", "https://example.com/song/1?c=inside-app-link"],
          ["rule", "/direct/1?c=inside-rule"],
          ["rule through boppin", "/bounced/1?wait=1500&c=inside-rule-boppin"],
          ["content script", "/track/1?how=known&c=inside-content&to=" + app("inside-content")],
          ["background script", "/track/1?how=known&by=tabs&c=inside-tabs&to=" + app("inside-tabs")],
          ["through boppin", "/track/1?how=via-boppin&wait=1500&c=inside-content-boppin"],
          ["content scheme", "/track/1?how=known&c=inside-scheme&to=" + encodeURIComponent("standin-music://song/1")],
          ["background scheme", "/track/1?how=known&by=tabs&c=inside-scheme-tabs&to=" + encodeURIComponent("standin-music://song/2")],
        ];
        return send(200, page("links", "Links", links.map(([name, to]) => "<p><a href=\"" + safe(to) + "\">" + name + "</a></p>").join(""), "#e6ecf3"));
      }
      case "/start":
        return send(200, page("another site", "A page with a link", "<h1>Another site</h1><p><a id=tap href=\"" + safe(p.get("to") ?? "") + "\">The song link</a>", "#dfe9ff"));
      default:
        return send(first === "/ready" ? 200 : 404, "ready");
    }
  };
  for (const port of [8787, 8788]) createServer(serve).listen(port);
  // Firefox's match patterns take no port, so the emulator's pages are on 80.
  if (process.env.PORT_80) createServer(serve).listen(80);
  if (certificates) createSecure({ key: readFileSync(join(certificates, "key.pem")), cert: readFileSync(join(certificates, "cert.pem")) }, serve).listen(443);
  return { notes, keep };
};

if (process.argv[1] === fileURLToPath(import.meta.url)) startHelper(process.argv[2], process.argv[3], (c) => "https://example.com/song/1?c=" + c);
