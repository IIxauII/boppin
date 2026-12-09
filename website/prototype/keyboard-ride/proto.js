// PROTOTYPE (#255). Moves the Paste box per form, and shows and sends what the browser reports, so
// what a phone did is read from numbers and not from memory.
(function () {
  var FORM = window.PROTO_FORM;
  var FORMS = ["script", "meta", "top", "scroll", "today"];
  var NAMES = { script: "rides: script", meta: "rides: setting", top: "goes to top", scroll: "page scrolls", today: "today" };
  var SAYS = {
    script: "The box rests at the bottom and is moved above the keyboard by script on visualViewport. After the first time it remembers the keyboard's height and leaves with it.",
    meta: "The box rests at the bottom, fixed to the layout's bottom edge. The viewport setting interactive-widget=resizes-content lets the keyboard shrink the layout. No script moves the box.",
    top: "Fallback: the box rests at the bottom and goes to the top once it is tapped or typed in, Suggestions below it. No keyboard geometry.",
    scroll: "Fallback: the box rests at the bottom of the page and the browser scrolls it into view. Suggestions above it.",
    today: "The landing page as it is on main.",
  };
  var root = document.documentElement, vv = window.visualViewport;
  var input = document.getElementById("url"), field = document.querySelector(".field");
  var deck = document.querySelector(".deck"), mark = document.querySelector(".hero .wordmark");
  var W = innerWidth, H = innerHeight;
  var kb = false, pre = false, preTimer = 0;
  var KEY = "proto-keyboard:" + W;
  var THRESHOLD = 120;

  function remembered() { try { return +localStorage.getItem(KEY) || 0; } catch (e) { return 0; } }
  function remember(height) { try { localStorage.setItem(KEY, String(Math.round(height))); } catch (e) {} }
  function setVar(name, value) { root.style.setProperty(name, value); }
  function setKb(on) { if (kb !== on) { kb = on; root.classList.toggle("kb", on); if (!on) restCheckSoon(); } }
  function seen() { return vv ? H - vv.height : 0; }
  function zoomed() { return !!vv && Math.abs(vv.scale - 1) > 0.01; }

  function place() {
    if (innerWidth !== W) { W = innerWidth; H = innerHeight; KEY = "proto-keyboard:" + W; } else if (innerHeight > H) H = innerHeight;
    if (FORM === "script") {
      setVar("--H", H + "px");
      // Blur ends it even if the browser still reports the keyboard (WebKit bug 300523).
      var up = !zoomed() && document.activeElement === input && seen() > THRESHOLD;
      if (up) {
        pre = false;
        setVar("--kbo", seen() + "px");
        setVar("--vis", vv.height + "px");
        setVar("--pan", vv.offsetTop + "px");
        remember(seen());
      } else if (!pre) setVar("--pan", "0px");
      setKb(up || pre);
    } else if (FORM === "meta") {
      setVar("--H", H + "px");
      setVar("--vis", innerHeight + "px");
      setKb(H - innerHeight > THRESHOLD);
    }
  }

  // Leave with the keyboard, not after it: iOS reports the keyboard only once it has finished rising.
  input.addEventListener("pointerdown", function () {
    if (FORM === "top") { setKb(true); return; }
    if (FORM !== "script" || kb || !remembered()) return;
    pre = true;
    setVar("--kbo", remembered() + "px");
    setVar("--vis", H - remembered() + "px");
    note("ahead");
    setKb(true);
    clearTimeout(preTimer);
    preTimer = setTimeout(function () { if (pre) { pre = false; place(); note("ahead-gave-up"); } }, 1200);
  });
  if (FORM === "top") {
    input.addEventListener("input", function () { setKb(true); });
    input.addEventListener("focusout", function () { setKb(false); });
  }

  // ---- What the browser reports ----
  function rect(el) { var b = el.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom), Math.round(b.left), Math.round(b.width)]; }
  function rowsInView() {
    var panel = document.querySelector(".suggest");
    if (!panel || panel.hidden) return null;
    var p = panel.getBoundingClientRect(), offset = vv ? vv.offsetTop : 0, height = vv ? vv.height : innerHeight;
    var top = Math.max(p.top, offset), bottom = Math.min(p.bottom, offset + height);
    var rows = panel.querySelectorAll("[role=option]"), n = 0;
    rows.forEach(function (row) { var b = row.getBoundingClientRect(); if (b.top >= top - 1 && b.bottom <= bottom + 1) n++; });
    return [n, rows.length];
  }
  function snapshot() {
    return {
      ih: innerHeight, iw: innerWidth, H: H,
      vh: vv ? +vv.height.toFixed(1) : null, vt: vv ? +vv.offsetTop.toFixed(1) : null, vp: vv ? +vv.pageTop.toFixed(1) : null, vs: vv ? +vv.scale.toFixed(2) : null,
      sy: Math.round(scrollY), focus: document.activeElement === input ? 1 : 0, kb: kb ? 1 : 0, pre: pre ? 1 : 0,
      box: rect(field), rec: rect(deck), mark: rect(mark), rows: rowsInView(),
    };
  }

  var session = Math.random().toString(36).slice(2, 8), queue = [], sent = 0, logging = true, names = [], frame = 0, lastKey = "", last = snapshot();
  function note(name) {
    names.push(name);
    if (frame) return;
    frame = requestAnimationFrame(function () {
      frame = 0;
      var s = snapshot(), key = JSON.stringify(s), which = names.join("+");
      names = [];
      last = s;
      if (key !== lastKey || /focus|ahead|rest|load/.test(which)) {
        lastKey = key;
        s.t = Math.round(performance.now());
        s.ev = which;
        queue.push(s);
      }
      draw();
    });
  }
  setInterval(function () {
    if (!logging || queue.length === 0) return;
    var events = queue;
    queue = [];
    fetch("/log", { method: "POST", keepalive: true, body: JSON.stringify({ session: session, form: FORM, ua: navigator.userAgent, screen: [screen.width, screen.height], dpr: devicePixelRatio, events: events }) })
      .then(function (answer) { if (answer.ok) sent += events.length; else logging = false; })
      .catch(function () { logging = false; });
  }, 700);

  // Is everything back where it was once the keyboard has gone?
  var base = null, restTimer = 0, verdict = null;
  function resting() { return !kb && seen() < THRESHOLD && H - innerHeight < THRESHOLD; }
  function onScreen(s) { return { box: s.box[0] - (s.vt || 0), rec: s.rec[0] - (s.vt || 0), size: s.rec[3], mark: s.mark[0] - (s.vt || 0), sy: s.sy, vt: s.vt || 0 }; }
  function restCheckSoon() {
    clearTimeout(restTimer);
    restTimer = setTimeout(function () {
      if (!resting()) return;
      var now = onScreen(snapshot());
      if (!base) { base = now; return; }
      verdict = { box: now.box - base.box, rec: now.rec - base.rec, size: now.size - base.size, mark: now.mark - base.mark, sy: now.sy, vt: now.vt };
      verdict.ok = !verdict.box && !verdict.rec && !verdict.size && !verdict.mark && !verdict.sy && !verdict.vt;
      queue.push({ t: Math.round(performance.now()), ev: "rest-check", verdict: verdict });
      draw();
    }, 900);
  }

  // ---- The prototype's own controls ----
  var bar = document.createElement("div");
  bar.className = "px";
  bar.innerHTML = '<div><button type="button" data-step="-1" aria-label="Previous form">‹</button><span>' + (FORMS.indexOf(FORM) + 1) + "/" + FORMS.length +
    '</span><button type="button" data-step="1" aria-label="Next form">›</button></div><button type="button" class="px-chip"></button>';
  var panel = document.createElement("div");
  panel.className = "px-panel";
  panel.hidden = true;
  document.body.append(bar, panel);
  var chip = bar.querySelector(".px-chip");
  // Keep focus, and a phone's keyboard, when the controls are pressed.
  [bar, panel].forEach(function (part) { part.addEventListener("mousedown", function (event) { event.preventDefault(); }); });
  bar.addEventListener("click", function (event) {
    var step = event.target.closest("[data-step]");
    if (step) { location.search = "?form=" + FORMS[(FORMS.indexOf(FORM) + +step.getAttribute("data-step") + FORMS.length) % FORMS.length]; return; }
    if (event.target.closest(".px-chip")) { panel.hidden = !panel.hidden; draw(); }
  });
  panel.addEventListener("click", function (event) {
    if (!event.target.closest("[data-forget]")) return;
    try { localStorage.removeItem(KEY); } catch (e) {}
    draw();
  });
  var flash = "";
  new MutationObserver(function () {
    if (document.querySelector("form.convert").classList.contains("busy")) flash = "pasted: no Bop page here";
    else if (flash) setTimeout(function () { flash = ""; draw(); }, 2500);
    note("dom");
  }).observe(document.querySelector("form.convert"), { attributes: true, attributeFilter: ["class", "hidden"], childList: true, subtree: true });

  function draw() {
    var s = last, covered = Math.max(0, Math.round(seen())), shrunk = Math.max(0, H - innerHeight);
    var line2 = flash || ("kb " + (covered > THRESHOLD ? covered : 0) + (s.vt ? " pan " + Math.round(s.vt) : "") + (s.rows ? " " + s.rows[0] + "/" + s.rows[1] : "") + (verdict ? (verdict.ok ? " ✓" : " ✗") : ""));
    chip.textContent = NAMES[FORM] + "\n" + line2;
    chip.classList.toggle("bad", !!verdict && !verdict.ok);
    if (panel.hidden) return;
    var lines = [
      "<b>" + (FORMS.indexOf(FORM) + 1) + "/" + FORMS.length + " " + NAMES[FORM] + "</b>  ?form=" + FORM,
      SAYS[FORM],
      "",
      "layout " + s.iw + "×" + s.ih + " (no keyboard: " + H + ")",
      vv ? "visual " + s.vh + " high, pushed up " + s.vt + ", page top " + s.vp + ", zoom " + s.vs : "no visualViewport",
      "page scrolled " + s.sy + " · box focused " + (s.focus ? "yes" : "no"),
      "keyboard covers " + (covered > THRESHOLD ? covered : 0) + (FORM === "meta" && covered > THRESHOLD ? (shrunk > THRESHOLD ? " · the layout shrank with it" : ' · <span class="bad">the layout did not shrink: the setting does nothing here</span>') : ""),
      "box " + (s.box[0] - (s.vt || 0)) + "–" + (s.box[1] - (s.vt || 0)) + " · record " + s.rec[3] + " wide at " + (s.rec[0] - (s.vt || 0)) + " · wordmark at " + (s.mark[0] - (s.vt || 0)) + " (down the screen)",
      s.rows ? "Suggestions in view: " + s.rows[0] + " of " + s.rows[1] : "Suggestions: closed",
      verdict
        ? "back at rest: " + (verdict.ok ? "everything where it was ✓" : '<span class="bad">box ' + verdict.box + ", record " + verdict.rec + " (size " + verdict.size + "), wordmark " + verdict.mark + ", page scrolled " + verdict.sy + ", pushed up " + verdict.vt + "</span>")
        : "back at rest: not closed a keyboard yet",
    ];
    if (FORM === "script") lines.push("remembered keyboard: " + (remembered() || "none") + '  <button type="button" data-forget>forget</button>');
    lines.push("", logging ? "sent to the machine serving this page: " + sent + " readings" : "readings are not being collected", navigator.userAgent);
    panel.innerHTML = lines.join("\n");
  }

  if (vv) {
    vv.addEventListener("resize", function () { place(); note("vv-resize"); });
    vv.addEventListener("scroll", function () { place(); note("vv-scroll"); });
  }
  window.addEventListener("resize", function () { place(); note("resize"); });
  window.addEventListener("scroll", function () { note("scroll"); });
  document.addEventListener("focusin", function () { place(); note("focusin"); });
  document.addEventListener("focusout", function () { setTimeout(function () { place(); note("focusout"); }, 0); });
  place();
  note("load");
  setTimeout(function () { note("load+1500"); if (resting()) base = onScreen(snapshot()); }, 1500);
})();
