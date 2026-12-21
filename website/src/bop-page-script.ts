import { bopPageRulesScript } from "./rules/bop-page-rules";
import { coverRetryScript, coverRulesScript } from "./rules/cover-rules";
import { saveOfferRulesScript } from "./rules/save-offer-rules";
import { ASKED_PATH } from "./rules/saved-music-app";
import { pageScript } from "./scripts";

// iOS kills a background page's socket within 12 s (#63), so a page coming back asks for the links found meanwhile and
// opens the socket again.
export const BOP_PAGE_SCRIPT = pageScript(`
${bopPageRulesScript("bopPageRules")}
${coverRulesScript("coverRules")}
${coverRetryScript("tryTheCoverAgain", "coverRules")}

function listen(livePath, linksPath, reader, openIn) {
  var listening = true, socket = null, doneAt = null;
  // A desktop's background tab keeps its socket, so the Auto-open of a link it sends meanwhile waits for the person to
  // come back, even past the end of listening.
  var leftAt = document.visibilityState === "hidden" ? performance.now() : null, held = [];
  var timer = setTimeout(stop, Math.max(0, bopPageRules.stopsListeningAt(null) - performance.now()));

  function buttonOf(musicApp) {
    return document.querySelector('a.music-app[data-music-app="' + musicApp + '"]');
  }
  function shows(musicApp) {
    var button = buttonOf(musicApp);
    return !button ? "no button" : button.classList.contains("is-search") ? "search link" : "real link";
  }
  function turnReal(link, sentAt) {
    if (!bopPageRules.replaces(link, sentAt, doneAt, shows)) return;
    var button = buttonOf(link.musicApp);
    var name = button.querySelector(".name");
    button.href = link.url;
    name.replaceChildren(button.getAttribute("data-name"));
    if (openIn[0]) name.prepend(srOnly(openIn[0]));
    if (openIn[1]) name.append(srOnly(openIn[1]));
    button.classList.remove("is-search");
    var now = performance.now(), takenAt = bopPageRules.takesAt(now, leftAt, null);
    if (takenAt === null) held.push({ link: link, at: now });
    else autoOpen(link, takenAt);
  }
  function autoOpen(link, takenAt) {
    if (bopPageRules.autoOpens(reader, { musicApp: link.musicApp, real: true }, takenAt)) location.replace(link.url);
  }
  function srOnly(text) {
    var span = document.createElement("span");
    span.className = "sr-only";
    span.textContent = text;
    return span;
  }
  function apply(links, sentAt) {
    if (Array.isArray(links)) links.forEach(function (link) { turnReal(link, sentAt); });
  }
  function stop() {
    listening = false;
    clearTimeout(timer);
    disconnect();
  }
  function disconnect() {
    if (!socket) return;
    var open = socket;
    socket = null;
    open.onmessage = open.onclose = null;
    try { open.close(); } catch (error) {}
  }

  // No retry when the socket fails: the links are stored, and coming back or a reload shows them.
  function connect() {
    try {
      socket = new WebSocket(location.origin.replace(/^http/, "ws") + livePath);
      socket.onmessage = function (event) {
        var message;
        try { message = JSON.parse(event.data); } catch (error) { return; }
        if (!listening) return;
        var now = performance.now();
        if (message && message.type === "done") doneAt = now;
        apply(bopPageRules.linksIn(message), now);
        if (now >= bopPageRules.stopsListeningAt(doneAt)) stop();
      };
      socket.onclose = function () { socket = null; };
    } catch (error) {
      socket = null;
    }
  }
  connect();

  document.addEventListener("visibilitychange", function () {
    if (document.visibilityState !== "visible") {
      leftAt = performance.now();
      return;
    }
    var askedAt = performance.now(), left = leftAt, waiting = held;
    leftAt = null;
    held = [];
    waiting.forEach(function (taken) { autoOpen(taken.link, bopPageRules.takesAt(taken.at, left, askedAt)); });
    if (!listening) return;
    // A timer held back in the background may not have fired yet.
    if (!bopPageRules.asksOnComingBack(askedAt, doneAt)) {
      stop();
      return;
    }
    // Safari says a socket it killed is still open, until it tells its close.
    disconnect();
    connect();
    // Safari may never connect a socket opened after the background (WebKit bug 308073, reported for addresses on a
    // local network), where a fetch still works.
    fetch(linksPath, { headers: { Accept: "application/json" } })
      .then(function (response) { return response.ok ? response.json() : null; })
      .then(function (answer) { if (answer) apply(answer.links, performance.now()); })
      .catch(function () {});
  });
}

function tryTheCover(cover) {
  var address = cover.getAttribute("src"), label = document.querySelector("#sleeve img.disc-label");
  var tried = coverRules.start("sleeve", true);
  function draw() { cover.classList.toggle("not-there", tried.shows !== "the cover"); }
  // A cover that failed before this script ran is complete, and its error event can still come.
  function failed() {
    if (tried.nextTryAt !== null) return;
    tried = coverRules.failed(tried, performance.now());
    draw();
    tryTheCoverAgain(tried, function (again) {
      tried = again;
      cover.src = address;
      if (label) label.src = address;
    });
  }
  cover.addEventListener("load", function () { tried = coverRules.loaded(tried); draw(); });
  cover.addEventListener("error", failed);
  if (!cover.complete) draw();
  else if (cover.naturalWidth > 0) cover.dispatchEvent(new Event("load"));
  else failed();
}
var sleeveCover = document.querySelector("#sleeve .art img");
if (sleeveCover) tryTheCover(sleeveCover);

var pair = document.querySelector(".pass-on");
if (pair) pair.hidden = false;
showShare();

var body = document.body;
// The Maker's arrival address counts only for this visit: a reload has to show a Receiver's page.
var address = body.getAttribute("data-address");
if (address) history.replaceState(history.state, "", address + location.hash);
var live = body.getAttribute("data-live");
if (live) listen(live, body.getAttribute("data-links"), { savedMusicApp: body.getAttribute("data-auto-open") || null, maker: body.hasAttribute("data-address") }, [body.getAttribute("data-open-in-before"), body.getAttribute("data-open-in-after")]);
var offer = document.querySelector(".save-offer");
if (!offer) return;
${saveOfferRulesScript("saveOfferRules")}
var offering = saveOfferRules.start(), asking = null;

document.addEventListener("click", function (event) {
  var musicApp = event.target.closest("a.music-app");
  if (musicApp) {
    var step = saveOfferRules.opened(offering, musicApp.getAttribute("data-music-app"));
    offering = step.offer;
    if (!step.writesAsked) return;
    offer.querySelector("[data-save-offer-name]").textContent = musicApp.getAttribute("data-name");
    offer.querySelector("[data-save-offer-yes]").href = musicApp.getAttribute("data-save");
    offer.hidden = false;
    asking = new AbortController();
    fetch(${JSON.stringify(ASKED_PATH)}, { keepalive: true, signal: asking.signal }).catch(function () {});
    return;
  }
  // Yes writes the same cookie: an answer still on its way would put "asked" over the music app just saved.
  if (event.target.closest("[data-save-offer-yes]")) asking.abort();
  if (!event.target.closest("[data-save-offer-no]")) return;
  offering = saveOfferRules.notNow(offering);
  offer.hidden = true;
});`);
