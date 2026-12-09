// PROTOTYPE (#255). Moves the Paste box per form, and shows and sends what the browser reports, so
// what a phone did is read from numbers and not from memory.
//
// Measured on an iPhone (Safari 26.4) with the first build of this file, and built on here:
// - Safari reports the keyboard's full height about 15 ms after the box takes focus, as the keyboard
//   starts to rise, so the box can leave with it and nothing has to be remembered.
// - A box that moves on pointerdown is gone when the finger lifts: the tap lands on nothing and no
//   keyboard comes. Nothing here moves before focus, or the tap's focus is given by script.
// - Safari scrolls the page (scrollY and offsetTop both say by how much) to bring a low box to the
//   middle of what the keyboard leaves, even a box already 8 above the keyboard. Fixed parts go with it.
// - safe-area-inset-bottom grows while the keyboard is up, so nothing is sized from it then.
(function () {
  var FORM = window.PROTO_FORM;
  var FORMS = ["script", "meta", "top", "scroll", "today", "lab"];
  var NAMES = { script: "rides: script", meta: "rides: setting", top: "goes to top", scroll: "page scrolls", today: "today", lab: "lab" };
  var SAYS = {
    script: "The box rests at the bottom and rises with the keyboard, moved by script on visualViewport. The page is held where it is: when the browser scrolls it to show the box, the script scrolls it back.",
    meta: "The box rests at the bottom, fixed to the layout's bottom edge. The viewport setting interactive-widget=resizes-content lets the keyboard shrink the layout. No script moves the box.",
    top: "Fallback: the box rests at the bottom and is at the top as soon as it is tapped, Suggestions below it. No keyboard geometry.",
    scroll: "Fallback: the box rests at the bottom of the page and the browser scrolls it into view. Suggestions above it.",
    today: "The landing page as it is on main.",
    lab: "Not a design. Tap the box, wait until it drops back (about 2 seconds), and tap again, until the chip says done. Each tap tries one way of bringing the box up and records what the browser did.",
  };
  var LAB = FORM === "lab", SCRIPT = FORM === "script" || LAB;
  var root = document.documentElement, vv = window.visualViewport;
  var form = document.querySelector("form.convert"), input = document.getElementById("url"), field = document.querySelector(".field");
  var deck = document.querySelector(".deck"), mark = document.querySelector(".hero .wordmark");
  var W = innerWidth, H = innerHeight;
  var kb = false, hold = false, lock = FORM === "script", locks = 0, glideTimer = 0;
  var THRESHOLD = 120;

  function setVar(name, value) { root.style.setProperty(name, value); }
  function setKb(on) { if (kb !== on) { kb = on; root.classList.toggle("kb", on); if (!on) restCheckSoon(); } }
  function seen() { return vv ? H - vv.height : 0; }
  function zoomed() { return !!vv && Math.abs(vv.scale - 1) > 0.01; }
  function resting() { return !kb && seen() < THRESHOLD && H - innerHeight < THRESHOLD; }

  // The safe area's bottom inset as it is with no keyboard: Safari reports a larger one while the
  // keyboard is up, which would shrink the record and move the box's rest.
  var probe = document.createElement("div");
  probe.style.cssText = "position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;padding-bottom:env(safe-area-inset-bottom,0px)";
  document.body.appendChild(probe);
  function freezeInset() { if (resting()) setVar("--sab", getComputedStyle(probe).paddingBottom); }

  // While the browser scrolls the page for the keyboard, the parts follow in the time it takes
  // (0.25 s in WebKit), not at once: it says where the scroll will end as it starts.
  function glide() {
    root.classList.add("gliding");
    clearTimeout(glideTimer);
    glideTimer = setTimeout(function () { root.classList.remove("gliding"); }, 320);
  }

  function place() {
    if (innerWidth !== W) { W = innerWidth; H = innerHeight; } else if (innerHeight > H) H = innerHeight;
    if (SCRIPT) {
      setVar("--H", H + "px");
      var up = !zoomed() && document.activeElement === input && seen() > THRESHOLD;
      if (up !== kb) glide();
      var pan = vv ? vv.offsetTop : 0;
      if (up) {
        // Safari's offsetTop is its scrollY; right after the scroll back it may not have caught up.
        if (lock && scrollY !== 0) { window.scrollTo(0, 0); locks++; pan = scrollY; }
        setVar("--kbo", seen() + "px");
        setVar("--vis", vv.height + "px");
      }
      setVar("--pan", pan + "px");
      setKb(up || hold);
    } else if (FORM === "meta") {
      setVar("--H", H + "px");
      setVar("--vis", innerHeight + "px");
      setKb(H - innerHeight > THRESHOLD);
    }
    freezeInset();
  }

  // ---- top: the box is at the top before it takes focus, so the browser has nothing to scroll to ----
  function ghost() {
    var from = field.getBoundingClientRect(), copy = field.cloneNode(true);
    copy.className += " px-ghost";
    copy.setAttribute("aria-hidden", "true");
    copy.querySelectorAll("[id]").forEach(function (each) { each.removeAttribute("id"); });
    copy.querySelectorAll("input,button").forEach(function (each) { each.tabIndex = -1; });
    copy.style.cssText = "left:" + from.left + "px;top:" + from.top + "px;width:" + from.width + "px";
    document.body.appendChild(copy);
    setTimeout(function () { copy.remove(); }, 260);
  }
  function snap(then) {
    root.classList.add("snap");
    then();
    void form.offsetHeight;
    requestAnimationFrame(function () { root.classList.remove("snap"); });
  }
  if (FORM === "top") {
    // The finger's lift gives the focus itself, in the same handler, which is what lets a script raise the keyboard.
    field.addEventListener("touchend", function (event) {
      if (kb || event.target.closest("[data-clear]")) return;
      event.preventDefault();
      ghost();
      snap(function () { setKb(true); });
      root.classList.add("pop");
      setTimeout(function () { root.classList.remove("pop"); }, 260);
      input.focus();
      note("tap-to-top");
    });
    field.addEventListener("mousedown", function () { setKb(true); });
    input.addEventListener("input", function () { setKb(true); });
    input.addEventListener("focusout", function () { setKb(false); });
  }

  // ---- What the browser reports ----
  function rect(el) { var b = el.getBoundingClientRect(); return [Math.round(b.top), Math.round(b.bottom), Math.round(b.left), Math.round(b.width)]; }
  function rowsInView() {
    var panel = document.querySelector(".suggest");
    if (!panel || panel.hidden) return null;
    var p = panel.getBoundingClientRect(), height = vv ? vv.height : innerHeight;
    var top = Math.max(p.top, 0), bottom = Math.min(p.bottom, height);
    var rows = panel.querySelectorAll("[role=option]"), n = 0;
    rows.forEach(function (row) { var b = row.getBoundingClientRect(); if (b.top >= top - 1 && b.bottom <= bottom + 1) n++; });
    return [n, rows.length];
  }
  // Places are down the screen: Safari's rects already are, whatever the page is scrolled by.
  function snapshot() {
    return {
      ih: innerHeight, iw: innerWidth, H: H,
      vh: vv ? +vv.height.toFixed(1) : null, vt: vv ? +vv.offsetTop.toFixed(1) : null, vs: vv ? +vv.scale.toFixed(2) : null,
      sy: Math.round(scrollY), focus: document.activeElement === input ? 1 : 0, kb: kb ? 1 : 0, locks: locks,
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
      if (key !== lastKey || /focus|tap|rest|load|input/.test(which)) {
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
    fetch("/log", { method: "POST", keepalive: true, body: JSON.stringify({ session: session, form: FORM, build: 2, ua: navigator.userAgent, screen: [screen.width, screen.height], dpr: devicePixelRatio, events: events }) })
      .then(function (answer) { if (answer.ok) sent += events.length; else logging = false; })
      .catch(function () { logging = false; });
  }, 700);

  // Is everything back where it was once the keyboard has gone?
  var base = null, restTimer = 0, verdict = null;
  function places(s) { return { box: s.box[0], rec: s.rec[0], size: s.rec[3], mark: s.mark[0], sy: s.sy, vt: s.vt || 0 }; }
  function restCheckSoon() {
    clearTimeout(restTimer);
    restTimer = setTimeout(function () {
      if (!resting()) return;
      var now = places(snapshot());
      if (!base) { base = now; return; }
      verdict = { box: now.box - base.box, rec: now.rec - base.rec, size: now.size - base.size, mark: now.mark - base.mark, sy: now.sy, vt: now.vt };
      verdict.ok = !verdict.box && !verdict.rec && !verdict.size && !verdict.mark && !verdict.sy && !verdict.vt;
      queue.push({ t: Math.round(performance.now()), ev: "rest-check", verdict: verdict });
      draw();
    }, 900);
  }

  // ---- lab: one way of bringing the box up per tap ----
  var TRIALS = ["natural", "lock", "placed-8", "placed-24", "placed-40", "placed-64", "placed-120", "hidden-8", "flip-8"];
  var trial = 0, running = false, labKeyboard = 0;
  function sample() { return { vh: vv ? +vv.height.toFixed(1) : null, vt: vv ? +vv.offsetTop.toFixed(1) : null, sy: Math.round(scrollY), ih: innerHeight, focus: document.activeElement === input ? 1 : 0, box: rect(field), rec: rect(deck) }; }
  function runTrial(name, undo) {
    running = true;
    var samples = {};
    [60, 350, 900, 1400].forEach(function (ms) { setTimeout(function () { samples[ms] = sample(); if (ms === 900 && seen() > THRESHOLD) labKeyboard = Math.round(seen()); }, ms); });
    setTimeout(function () {
      queue.push({ t: Math.round(performance.now()), ev: "lab", trial: name, keyboard: labKeyboard, locks: locks, samples: samples });
      input.blur();
      hold = false; lock = false; locks = 0;
      root.style.removeProperty("--gap");
      if (undo) undo();
      place();
      trial++;
      setTimeout(function () { running = false; draw(); }, 600);
      draw();
    }, 1500);
    draw();
  }
  if (LAB) {
    field.addEventListener("touchend", function (event) {
      if (running || trial >= TRIALS.length) { event.preventDefault(); return; }
      var name = TRIALS[trial];
      // The browser's own focus: the box is at rest when it comes.
      if (name === "natural" || name === "lock") { lock = name === "lock"; runTrial(name); return; }
      // Focus by script, the box already in place above where the keyboard will be.
      event.preventDefault();
      var keyboard = labKeyboard || Math.round(H * 0.34), gap = +name.split("-")[1], undo = null;
      setVar("--kbo", keyboard + "px");
      setVar("--gap", gap + "px");
      hold = true;
      var before = field.getBoundingClientRect().top;
      snap(function () { setKb(true); });
      if (name === "hidden-8") {
        field.style.opacity = "0";
        setTimeout(function () { field.style.opacity = ""; }, 350);
      }
      if (name === "flip-8") {
        // In place for the layout, drawn where it rested, and let go from there.
        form.style.transform = "translateY(" + (before - field.getBoundingClientRect().top) + "px)";
        void form.offsetHeight;
        undo = function () { form.style.transition = ""; form.style.transform = ""; };
        requestAnimationFrame(function () { form.style.transition = "transform .28s cubic-bezier(.2,.8,.2,1)"; form.style.transform = "none"; });
      }
      input.focus();
      runTrial(name, undo);
    });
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
  var flash = "";
  new MutationObserver(function () {
    if (form.classList.contains("busy")) flash = "pasted: no Bop page here";
    else if (flash) setTimeout(function () { flash = ""; draw(); }, 2500);
    note("dom");
  }).observe(form, { attributes: true, attributeFilter: ["class", "hidden"], childList: true, subtree: true });

  function draw() {
    var s = last, covered = Math.max(0, Math.round(seen())), shrunk = Math.max(0, H - innerHeight);
    var line2 = flash || ("kb " + (covered > THRESHOLD ? covered : 0) + (s.vt ? " pan " + Math.round(s.vt) : "") + (s.rows ? " " + s.rows[0] + "/" + s.rows[1] : "") + (verdict ? (verdict.ok ? " ✓" : " ✗") : ""));
    if (LAB) line2 = trial >= TRIALS.length ? "done ✓ thanks" : running ? (trial + 1) + "/" + TRIALS.length + " wait…" : (trial + 1) + "/" + TRIALS.length + " tap the box";
    chip.textContent = NAMES[FORM] + "\n" + line2;
    chip.classList.toggle("bad", (!!verdict && !verdict.ok && !LAB) || (LAB && !running && trial < TRIALS.length));
    if (panel.hidden) return;
    var lines = [
      "<b>" + (FORMS.indexOf(FORM) + 1) + "/" + FORMS.length + " " + NAMES[FORM] + "</b>  ?form=" + FORM,
      SAYS[FORM],
      "",
      "layout " + s.iw + "×" + s.ih + " (no keyboard: " + H + ")",
      vv ? "visual " + s.vh + " high, page scrolled " + s.sy + " (offsetTop " + s.vt + "), zoom " + s.vs : "no visualViewport",
      "box focused " + (s.focus ? "yes" : "no") + (SCRIPT ? " · page scrolled back " + locks + " times" : ""),
      "keyboard covers " + (covered > THRESHOLD ? covered : 0) + (FORM === "meta" && covered > THRESHOLD ? (shrunk > THRESHOLD && !s.sy ? " · the layout shrank with it" : ' · <span class="bad">the browser scrolled the page instead: the setting does nothing here</span>') : ""),
      "box " + s.box[0] + "–" + s.box[1] + " · record " + s.rec[3] + " wide at " + s.rec[0] + " · wordmark at " + s.mark[0] + " (down the screen)",
      s.rows ? "Suggestions in view: " + s.rows[0] + " of " + s.rows[1] : "Suggestions: closed",
      verdict
        ? "back at rest: " + (verdict.ok ? "everything where it was ✓" : '<span class="bad">box ' + verdict.box + ", record " + verdict.rec + " (size " + verdict.size + "), wordmark " + verdict.mark + ", page scrolled " + verdict.sy + ", offsetTop " + verdict.vt + "</span>")
        : "back at rest: not closed a keyboard yet",
    ];
    lines.push("", logging ? "sent to the machine serving this page: " + sent + " readings" : "readings are not being collected", navigator.userAgent);
    panel.innerHTML = lines.join("\n");
  }

  if (vv) {
    vv.addEventListener("resize", function () { place(); note("vv-resize"); });
    vv.addEventListener("scroll", function () { place(); note("vv-scroll"); });
  }
  window.addEventListener("resize", function () { place(); note("resize"); });
  window.addEventListener("scroll", function () { place(); note("scroll"); });
  document.addEventListener("focusin", function () { place(); note("focusin"); });
  document.addEventListener("focusout", function () { setTimeout(function () { place(); note("focusout"); }, 0); });
  input.addEventListener("input", function () { note("input"); });
  place();
  note("load");
  setTimeout(function () { note("load+1500"); if (resting()) base = places(snapshot()); }, 1500);
})();
