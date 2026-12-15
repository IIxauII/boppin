#!/usr/bin/env python3
"""PROTOTYPE for #389, never merged. When does a music app's web link reach the Android boppin app? Installs the
throwaway apps in the order a case needs, taps links as a person would, over adb, and writes down what opened.
usage: drive.py <out folder> <folder of APKs> <regex of cases>"""
import base64, json, re, subprocess, sys, threading, time, traceback
from pathlib import Path

OUT = Path(sys.argv[1])
APKS = Path(sys.argv[2])
ONLY = re.compile(sys.argv[3] if len(sys.argv) > 3 and sys.argv[3] else ".")
OUT.mkdir(parents=True, exist_ok=True)
results = []


def run(args, timeout=60, binary=False):
    try:
        done = subprocess.run(args, capture_output=True, timeout=timeout)
        return done.stdout if binary else (done.stdout + done.stderr).decode("utf-8", "replace").replace("\r", "")
    except subprocess.TimeoutExpired:
        return b"" if binary else "(timed out)"


def sh(command, timeout=60):
    return run(["adb", "shell", command], timeout)


SDK = int(sh("getprop ro.build.version.sdk").strip())
WIDTH, HEIGHT = map(int, re.findall(r"(\d+)x(\d+)", sh("wm size"))[-1])


def note(text):
    sh(f"log -t Links389 'DRIVER {text}'")


def eyes():
    for _ in range(3):
        said = sh("am instrument -w -r de.eyes/.Eyes", 40)
        found = re.search(r"INSTRUMENTATION_RESULT: eyes=(\S+)", said)
        if found:
            return json.loads(base64.b64decode(found.group(1)))
        time.sleep(1)
    print("eyes saw nothing:", said[:300])
    return []


def read(picture, pattern):
    """Where a picture shows a word, for a window whose elements Android doesn't list."""
    said = run(["tesseract", str(picture), "-", "--psm", "11", "tsv"], 90)
    for line in said.split("\n"):
        cells = line.split("\t")
        if len(cells) == 12 and re.search(pattern, cells[11]):
            l, t, w, h = map(int, cells[6:10])
            return {"text": cells[11], "pkg": "picture", "cls": "picture", "b": [l, t, l + w, t + h]}
    return None


def label(node):
    return node.get("text") or node.get("desc") or ""


def seen(nodes):
    return [f"{label(n)} <{n['pkg'].split('.')[-1]} {n['cls'].split('.')[-1]}> {n['b']}" for n in nodes if label(n)]


def find(nodes, pattern, **is_):
    for n in nodes:
        b = n["b"]
        if b[2] - b[0] < 8 or b[3] - b[1] < 8 or b[3] > HEIGHT + 5:
            continue
        if re.search(pattern, label(n)) and all(re.search(v, str(n.get(k, ""))) for k, v in is_.items()):
            return n
    return None


def wait_to_find(pattern, seconds=10, **is_):
    end = time.time() + seconds
    while True:
        nodes = eyes()
        node = find(nodes, pattern, **is_)
        if node or time.time() > end:
            return node, nodes


def middle(node):
    l, t, r, b = node["b"]
    return (l + r) // 2, (t + b) // 2


def tap(node_or_xy):
    x, y = middle(node_or_xy) if isinstance(node_or_xy, dict) else node_or_xy
    sh(f"log -t Links389 'DRIVER taps {x},{y}'; input tap {x} {y}")


def key(name):
    sh(f"log -t Links389 'DRIVER presses {name}'; input keyevent {name}")


def top():
    said = sh("dumpsys activity activities")
    found = re.search(r"(?:topResumedActivity|mResumedActivity|ResumedActivity)[=:]\s*ActivityRecord\{\S+ \S+ (\S+?)[ }]", said)
    return found.group(1) if found else "?"


def said_so_far():
    return run(["adb", "logcat", "-d", "-v", "epoch", "-s", "Links389"])


def wait_to_hear(pattern, seconds):
    end = time.time() + seconds
    while time.time() < end:
        if re.search(pattern, said_so_far()):
            return True
        time.sleep(0.3)
    return False


SYSTEM = re.compile(r"IntentFilterVerif|IntentFilterIntentOp|SingleHostAsync|DomainVerif|StatementService|Background activity|BAL_|START u0|Displayed|ClipboardService|ActivityTaskManager: .*(block|Abort)|abort|Splash|starting window|FATAL|AndroidRuntime|clipboard", re.I)


class Case:
    def __init__(self, name):
        self.name, self.folder = name, OUT / name
        self.facts = {"case": name, "sdk": SDK, "tops": []}

    def __enter__(self):
        print(f"::group::{self.name}", flush=True)
        self.folder.mkdir(parents=True, exist_ok=True)
        return self

    def picture(self, name):
        data = run(["adb", "exec-out", "screencap", "-p"], 30, True)
        (self.folder / f"{name}.png").write_bytes(data)

    def film(self):
        run(["adb", "logcat", "-c"])
        sh("rm -f /sdcard/389.mp4")
        self.filming = subprocess.Popen(["adb", "shell", f"screenrecord --size {WIDTH // 4 * 2}x{HEIGHT // 4 * 2} --bit-rate 6000000 --time-limit 170 /sdcard/389.mp4"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(1.5)
        note("films")

    def where(self, at):
        t = top()
        self.facts["tops"].append([at, t])
        note(f"in front {at}: {t}")

    def look(self, name):
        nodes = eyes()
        (self.folder / f"{name}.txt").write_text("\n".join(seen(nodes)))
        return nodes

    def after_the_music(self, backs=2):
        """The music app came, or didn't: what is in front now and after each Back."""
        self.facts["opened"] = wait_to_hear("MUSIC opened", 18)
        time.sleep(2)
        self.picture("3-after")
        self.where("after")
        for i in range(backs):
            key("KEYCODE_BACK")
            time.sleep(2)
            self.picture(f"4-back-{i + 1}")
            self.where(f"back {i + 1}")

    def __exit__(self, kind, wrong, trace):
        if wrong:
            self.facts["wrong"] = "".join(traceback.format_exception(kind, wrong, trace))[-1500:]
            self.picture("wrong")
            try:
                self.look("wrong")
            except Exception:
                pass
        if hasattr(self, "filming"):
            sh("kill -2 $(pidof screenrecord)")
            try:
                self.filming.wait(15)
            except subprocess.TimeoutExpired:
                self.filming.kill()
            time.sleep(1)
            run(["adb", "pull", "/sdcard/389.mp4", str(self.folder / "film.mp4")])
        log = run(["adb", "logcat", "-d", "-v", "epoch"])
        (self.folder / "logcat.txt").write_text(log)
        self.facts["notes"] = [l for l in log.split("\n") if " Links389: " in l]
        self.facts["system"] = [l[:400] for l in log.split("\n") if SYSTEM.search(l) and "Links389" not in l and "adbd" not in l][:60]
        results.append(self.facts)
        (OUT / "results.json").write_text(json.dumps(results, indent=1))
        print(json.dumps({k: v for k, v in self.facts.items() if k != "system"}, indent=1)[:6000])
        print("::endgroup::", flush=True)
        return not isinstance(wrong, KeyboardInterrupt)



# ---- the apps

MUSIC_LINK = "https://music.example.com/track/1"
OTHER_LINK = "https://open.example.com/track/1"
CLAIMED = "https://boppin.de/s/ABCDEFGH"
NEW = SDK >= 31
BOPPIN, MUSIC, SAVED = "de.boppin", "de.music", "de.saved"


def install(name):
    note(f"installs {name}")
    said = run(["adb", "install", "-r", "-g", str(APKS / f"{name}.apk")], 180)
    if "Success" not in said:
        raise RuntimeError(f"{name}: {said}")


def remove(*packages):
    for p in packages:
        run(["adb", "uninstall", p], 60)


def claims():
    """What Android keeps about who opens which address."""
    if NEW:
        said = ""
        for p in (BOPPIN, MUSIC, "com.google.android.apps.youtube.music"):
            said += sh(f"pm get-app-links --user 0 {p}") + "\n"
        return said
    said = sh("dumpsys package domain-preferred-apps")
    return "\n".join(l for l in said.split("\n") if l.strip())[:6000]


def state(package, host):
    """verified / selected / none, read from the same place."""
    if NEW:
        said = sh(f"pm get-app-links --user 0 {package}")
        mark = re.search(rf"^\s+{re.escape(host)}: (\S+)", said, re.M)
        part = said.split("Selection state:")[-1] if "Selection state:" in said else ""
        on = re.search(r"Enabled:(.*?)(Disabled:|$)", part, re.S)
        return f"{mark.group(1) if mark else '-'}{', selected' if on and host in on.group(1) else ''}"
    # Android's own check of the whole app / what the person (or a command) chose for it.
    said = sh("dumpsys package domain-preferred-apps")
    parts = said.split("App linkages for user 0:")
    found = [re.search(rf"Package: {re.escape(package)}\s+Domains:[^\n]*\s+Status:\s+(\w+)", p) for p in parts]
    return " / ".join(f.group(1) if f else "-" for f in found)


def approve(package, host):
    if NEW:
        # Google's images answer for a made-up address some seconds after an install, and would undo the approval.
        for _ in range(20):
            if state(package, host) not in ("none", "-"):
                break
            time.sleep(1)
        return sh(f"pm set-app-links --package {package} 1 {host}") + sh(f"pm get-app-links {package}")
    return sh(f"pm set-app-link {package} always")


def select(host, on=True):
    return sh(f"pm set-app-links-user-selection --user 0 --package {BOPPIN} {str(on).lower()} {host}")


def wait_verified(package, host, seconds=90):
    """Android's own check, against the runner's server. The seconds it took, or None."""
    start = time.time()
    while time.time() - start < seconds:
        now = state(package, host)
        if (now.startswith("verified") if NEW else now.startswith("always")):
            return round(time.time() - start, 1)
        time.sleep(1)
    return None


def fresh_apps():
    """No screen left from the tap before: an app opened from a chat stays in the chat's task."""
    for p in ("de.standin", MUSIC, SAVED, "com.android.chrome", "org.chromium.webview_shell", "com.google.android.apps.youtube.music"):
        sh(f"am force-stop {p}")
    if NEW and not state(SAVED, "saved.example.com").startswith("verified"):
        approve(SAVED, "saved.example.com")


def front():
    t = top()
    return t


def chat(url):
    key("KEYCODE_HOME")
    time.sleep(1)
    fresh_apps()
    sh(f"am start -W --activity-clear-task -n de.standin/.Chat --es link '{url}'")
    node, nodes = wait_to_find(f"^{re.escape(url)}$", 15, pkg="standin")
    if not node:
        raise RuntimeError("no chat")
    return node


def tap_text(node):
    l, t, r, b = node["b"]
    tap((l + min(120, (r - l) // 2), t + min(60, (b - t) // 2)))


def heard(since):
    return [l.split("Links389: ", 1)[-1] for l in said_so_far().split("\n")[since:] if re.search("CAUGHT|CAME BACK|MUSIC |OPEN|browser is", l) and "DRIVER" not in l]


def tap_link(c, url, name, settle=7, keep=True):
    """A tap on a link in the stand-in chat, and what came of it."""
    node = chat(url)
    c.picture(f"{name}-a-chat")
    since = len(said_so_far().split("\n"))
    note(f"taps {url}")
    tap_text(node)
    time.sleep(2)
    at_once = front()
    c.picture(f"{name}-b-2s")
    if "esolver" in at_once or "hooser" in at_once:
        c.look(f"{name}-b-2s")
    elif settle:
        time.sleep(settle - 2)
    now = front()
    c.picture(f"{name}-c-after")
    c.look(f"{name}-c-after")
    c.facts.setdefault("taps", []).append({"what": name, "link": url, "after 2 s": at_once, "then": now, "said": heard(since)})
    return at_once


def choose(c, name, who, how):
    """The chooser is up: picks who, then Just once or Always, as this Android shows it."""
    since = len(said_so_far().split("\n"))
    nodes = c.look(f"{name}-chooser")
    c.picture(f"{name}-chooser")
    first_buttons = find(nodes, f"(?i)^{how}$")
    facts = {"what": name + ", chooser", "shows": [label(n) for n in nodes if label(n) and "system" not in n["pkg"] and "standin" not in n["pkg"]]}
    c.facts.setdefault("taps", []).append(facts)
    if not find(nodes, f"(?i)(open|links) with {who}"):
        row = find(nodes, f"^{who}$")
        if not row:
            # The row's label may be the link's app in two lines, or the sheet only half open.
            sh(f"input swipe {WIDTH // 2} {HEIGHT * 3 // 4} {WIDTH // 2} {HEIGHT // 3} 300")
            time.sleep(1)
            nodes = c.look(f"{name}-chooser-wide")
            c.picture(f"{name}-chooser-wide")
            row = find(nodes, f"^{who}$")
        if not row:
            facts["wrong"] = f"no {who}"
            return False
        tap(row)
        time.sleep(1.5)
        nodes = c.look(f"{name}-picked")
        c.picture(f"{name}-picked")
        facts["after the pick shows"] = [label(n) for n in nodes if label(n) and "system" not in n["pkg"]][:30]
    # Android 8 lists nothing for a while once a row is picked: the buttons stay where they were.
    button = find(nodes, f"(?i)^{how}$") or first_buttons
    facts["button"] = label(button) if button else None
    if button:
        tap(button)
    time.sleep(6)
    c.picture(f"{name}-then")
    c.look(f"{name}-then")
    facts.update({"then": front(), "said": heard(since)})
    return True


def always(c, link, who):
    """Android offers Always only for the app picked last time: a pick of another one opens it once."""
    for n in range(1, 4):
        at = tap_link(c, link, f"always, tap {n}")
        if "esolver" not in at:
            return
        choose(c, f"always, tap {n}", who, "always")


def find_down(c, name, pattern, times=5):
    for n in range(times):
        nodes = eyes()
        node = find(nodes, pattern)
        if node:
            return node
        sh(f"input swipe {WIDTH // 2} {HEIGHT * 2 // 3} {WIDTH // 2} {HEIGHT // 3} 300")
        time.sleep(1)
    c.picture(f"{name}-not-found")
    c.look(f"{name}-not-found")
    return None


def open_by_default(c, name, through_boppin=True, package=BOPPIN):
    if through_boppin:
        key("KEYCODE_HOME")
        sh("am force-stop com.android.settings")
        sh("am start -W -n de.boppin/.Setup389")
        node, _ = wait_to_find("Open Android's settings", 10)
        c.picture(f"{name}-0-boppin")
        tap(node)
    else:
        sh("am force-stop com.android.settings")
        sh(f"am start -W -a android.settings.APP_OPEN_BY_DEFAULT_SETTINGS -d package:{package}")
    node, nodes = wait_to_find("(?i)add link", 12)
    time.sleep(1)
    c.picture(f"{name}-1-open-by-default")
    nodes = c.look(f"{name}-1-open-by-default")
    c.facts[f"{name}: Open by default shows"] = [label(n) for n in nodes if label(n) and "systemui" not in n["pkg"]]
    return find(nodes, "(?i)add link"), nodes


def add_link(c, name, node, hosts):
    """The Add link dialog: ticks the hosts it can and presses Add."""
    tap(node)
    time.sleep(2.5)
    nodes = c.look(f"{name}-2-dialog")
    c.picture(f"{name}-2-dialog")
    c.facts[f"{name}: the dialog shows"] = [label(n) for n in nodes if label(n) and "systemui" not in n["pkg"]]
    for host in hosts:
        row = find(nodes, f"^{re.escape(host)}$")
        if row:
            tap(row)
            time.sleep(0.8)
    c.picture(f"{name}-3-ticked")
    nodes = c.look(f"{name}-3-ticked")
    add = find(nodes, "(?i)^add( \\(\\d+\\))?$")
    c.facts[f"{name}: the button"] = label(add) if add else None
    if add:
        tap(add)
        time.sleep(2)
    c.picture(f"{name}-4-after-add")
    c.look(f"{name}-4-after-add")
    c.facts[f"{name}: state after"] = {h: state(BOPPIN, h) for h in hosts}


def case(name):
    def made(does):
        if not ONLY.search(name):
            return
        with Case(name) as c:
            c.film()
            does(c)
            (c.folder / "claims.txt").write_text(claims())
    return made


# ---- what a run is made of

def setup():
    sh("settings put global hide_error_dialogs 1")
    sh("settings put system screen_off_timeout 1800000")
    sh("logcat -G 8M")
    sh("svc power stayon true")
    sh("input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard")
    remove(BOPPIN, MUSIC, SAVED)
    install("eyes")
    install("chat")
    key("KEYCODE_HOME")
    eyes()
    # Android 8.0 stops its own address check from working in the background, which ends it with a crash.
    print(sh("dumpsys deviceidle whitelist +com.android.statementservice"))
    (OUT / "packages.txt").write_text(sh("pm list packages"))
    (OUT / "browsers.txt").write_text(sh("cmd package query-activities --brief -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d https://example.org"))
    sh("echo 'chrome --disable-fre --no-default-browser-check --no-first-run' > /data/local/tmp/chrome-command-line; am set-debug-app --persistent com.android.chrome")
    sh("pm grant com.android.chrome android.permission.POST_NOTIFICATIONS")
    run(["adb", "reverse", "tcp:8788", "tcp:8788"])
    install("saved")
    print(approve(SAVED, "saved.example.com"))
    print((OUT / "browsers.txt").read_text())


def android_12_and_later():
    @case("walk")
    def _(c):
        """No music app: the browser first, then boppin's way to the dialog, then a caught link."""
        remove(BOPPIN, MUSIC)
        install("boppin-declared")
        time.sleep(3)
        tap_link(c, MUSIC_LINK, "before")
        node, _ = open_by_default(c, "walk")
        add_link(c, "walk", node, ["music.example.com"])
        key("KEYCODE_BACK")
        time.sleep(2)
        c.picture("walk-5-back-in-boppin")
        c.look("walk-5-back-in-boppin")
        c.where("after Back")
        tap_link(c, MUSIC_LINK, "added")
        key("KEYCODE_BACK")
        time.sleep(1.5)
        c.where("Back from the music app")
        tap_link(c, OTHER_LINK, "not added")

    @case("walk-many")
    def _(c):
        remove(BOPPIN, MUSIC)
        install("boppin-many")
        node, _ = open_by_default(c, "many")
        add_link(c, "many", node, [])

    @case("claim-beside")
    def _(c):
        """boppin.de's own claim, with the music apps' addresses declared beside it."""
        remove(BOPPIN, MUSIC)
        install("boppin-declared")
        c.facts["boppin.de verified after"] = wait_verified(BOPPIN, "boppin.de", 60)
        c.facts["claims"] = claims()
        tap_link(c, CLAIMED, "claimed link")
        tap_link(c, MUSIC_LINK, "music link")
        node, _ = open_by_default(c, "beside")
        add_link(c, "beside", node, ["music.example.com"])
        tap_link(c, MUSIC_LINK, "added")
        tap_link(c, CLAIMED, "claimed link, still")

    @case("installed-verified")
    def _(c):
        """The music app is there and verified before boppin asks for its address."""
        remove(BOPPIN, MUSIC)
        install("music")
        c.facts["verified after"] = wait_verified(MUSIC, "music.example.com", REAL_WAIT)
        if c.facts["verified after"] is None:
            c.facts["approved by command"] = approve(MUSIC, "music.example.com")
        install("boppin-declared")
        time.sleep(3)
        c.facts["states"] = [state(MUSIC, "music.example.com"), state(BOPPIN, "music.example.com")]
        tap_link(c, MUSIC_LINK, "installed")
        node, _ = open_by_default(c, "taken")
        add_link(c, "taken", node, ["music.example.com"])
        key("KEYCODE_BACK")
        # The way round: the music app's own switch.
        _, nodes = open_by_default(c, "music-app", False, MUSIC)
        switch = find(nodes, "(?i)open supported links|^in your browser")
        tap(switch)
        time.sleep(2)
        c.picture("music-app-5-switched-off")
        c.look("music-app-5-switched-off")
        c.facts["music app switched off"] = sh(f"pm get-app-links --user 0 {MUSIC}")
        tap_link(c, MUSIC_LINK, "switched off")
        node, _ = open_by_default(c, "freed")
        add_link(c, "freed", node, ["music.example.com"])
        tap_link(c, MUSIC_LINK, "freed and added")
        _, nodes = open_by_default(c, "music-app-again", False, MUSIC)
        tap(find(nodes, "(?i)open supported links|^in the app$"))
        time.sleep(2)
        c.facts["states, switched on again"] = [state(MUSIC, "music.example.com"), state(BOPPIN, "music.example.com")]
        tap_link(c, MUSIC_LINK, "switched on again")

    @case("installed-afterwards")
    def _(c):
        """boppin has the address, then the music app comes."""
        remove(BOPPIN, MUSIC)
        install("boppin-declared")
        time.sleep(3)
        c.facts["selected"] = select("music.example.com") + state(BOPPIN, "music.example.com")
        tap_link(c, MUSIC_LINK, "alone")
        start = time.time()
        install("music")
        steps = [[round(time.time() - start, 1), state(MUSIC, "music.example.com"), state(BOPPIN, "music.example.com")]]
        while time.time() - start < REAL_WAIT + 5:
            now = [state(MUSIC, "music.example.com"), state(BOPPIN, "music.example.com")]
            if now != steps[-1][1:]:
                steps.append([round(time.time() - start, 1)] + now)
            if now[0].startswith("verified"):
                break
            time.sleep(0.5)
        c.facts["seconds after install, music app, boppin"] = steps
        if not steps[-1][1].startswith("verified"):
            tap_link(c, MUSIC_LINK, "installed, not verified")
            c.facts["approved by command"] = approve(MUSIC, "music.example.com")
            c.facts["states after the command"] = [state(MUSIC, "music.example.com"), state(BOPPIN, "music.example.com")]
        tap_link(c, MUSIC_LINK, "installed and verified")
        sh("am start -W -n de.boppin/.Setup389")
        time.sleep(2)
        c.picture("boppin-after")
        remove(MUSIC)
        time.sleep(2)
        c.facts["after the music app is gone"] = state(BOPPIN, "music.example.com")
        tap_link(c, MUSIC_LINK, "music app gone again")


def own_links(c):
    for what in ("plain", "nonbrowser", "browser", "selector", "package"):
        tap_link(c, f"{MUSIC_LINK}?do={what}&w=1000", f"own-{what}", settle=8)


def android_8_to_11():
    def claim(variant, update_from=None):
        def does(c):
            remove(BOPPIN, MUSIC)
            if update_from:
                install(f"boppin-{update_from}")
                c.facts["before the update"] = [wait_verified(BOPPIN, "boppin.de", 60), state(BOPPIN, "")]
            install(f"boppin-{variant}")
            c.facts["verified after"] = wait_verified(BOPPIN, "boppin.de", 45 if not update_from else 5)
            if update_from:
                time.sleep(25)
            c.facts["state"] = state(BOPPIN, "boppin.de")
            c.facts["claims"] = claims()
            tap_link(c, CLAIMED, "claimed link")
            tap_link(c, MUSIC_LINK, "music link")
        return does

    case("claim-none")(claim("none"))
    case("claim-declared")(claim("declared"))
    case("claim-alias-off")(claim("aliasoff"))
    case("claim-mixed")(claim("mixed"))
    case("claim-updated-to-declared")(claim("declared", "none"))
    case("claim-updated-to-mixed")(claim("mixed", "none"))

    @case("always-then-music")
    def _(c):
        """No music app: the chooser, Just once, Always for boppin, then the music app comes."""
        remove(BOPPIN, MUSIC)
        install("boppin-declared")
        time.sleep(25)
        tap_link(c, MUSIC_LINK, "first tap")
        choose(c, "just once", "boppin", "just once")
        tap_link(c, MUSIC_LINK, "second tap")
        choose(c, "always", "boppin", "always")
        c.facts["state after Always"] = state(BOPPIN, "")
        c.facts["claims after Always"] = claims()
        tap_link(c, MUSIC_LINK, "after Always")
        tap_link(c, OTHER_LINK, "another declared address")
        tap_link(c, CLAIMED, "claimed link")
        own_links(c)
        install("music")
        c.facts["music verified after"] = wait_verified(MUSIC, "music.example.com", 60)
        c.facts["claims with the music app"] = claims()
        tap_link(c, MUSIC_LINK, "music app installed afterwards")

    @case("settings-choice")
    def _(c):
        """The choice for all of boppin's links in Android 8 to 11's own settings, beside a verified music app."""
        remove(BOPPIN, MUSIC)
        install("music")
        c.facts["music verified after"] = wait_verified(MUSIC, "music.example.com", 60)
        install("boppin-declared")
        time.sleep(25)
        sh("am force-stop com.android.settings")
        sh("am start -W -n de.boppin/.Setup389")
        node, _ = wait_to_find("Open Android's settings", 10)
        tap(node)
        time.sleep(3)
        c.picture("settings-1-app")
        row = find_down(c, "settings-1", "(?i)^open by default$", 2)
        if not row:
            more = find_down(c, "settings-1-advanced", "(?i)^advanced$")
            tap(more)
            time.sleep(1.5)
            row = find_down(c, "settings-1-more", "(?i)^open by default$")
        c.picture("settings-2-row")
        tap(row)
        time.sleep(2)
        c.picture("settings-3-open-by-default")
        c.look("settings-3-open-by-default")
        tap(find_down(c, "settings-3", "(?i)^open supported links$"))
        time.sleep(1.5)
        c.picture("settings-4-choice")
        nodes = c.look("settings-4-choice")
        c.facts["the choice"] = [label(n) for n in nodes if label(n) and "systemui" not in n["pkg"]]
        # Android 8's popup is in no list of elements: its first row, where the picture shows it.
        tap(find(nodes, "^(Open in this app|Allow app to open supported links)$") or (WIDTH // 3, 682))
        time.sleep(1.5)
        c.picture("settings-5-chosen")
        c.look("settings-5-chosen")
        c.facts["states"] = [state(BOPPIN, ""), state(MUSIC, "")]
        tap_link(c, MUSIC_LINK, "music link")
        tap_link(c, OTHER_LINK, "another address")
        tap_link(c, CLAIMED, "claimed link")
        # The music app comes again, so it is the newer of the two.
        remove(MUSIC)
        install("music")
        c.facts["music verified again after"] = wait_verified(MUSIC, "music.example.com", 60)
        tap_link(c, MUSIC_LINK, "music app installed anew")

    @case("mixed-and-music")
    def _(c):
        """boppin verified with the music apps' addresses kept out of the check, and the music app verified too."""
        for first, then in (("music", "boppin-mixed"), ("boppin-mixed", "music")):
            remove(BOPPIN, MUSIC)
            for name in (first, then):
                install(name)
                package, host = (MUSIC, "music.example.com") if name == "music" else (BOPPIN, "boppin.de")
                c.facts[f"{first} first: {name} verified after"] = wait_verified(package, host, 60)
                time.sleep(2)
            tap_link(c, MUSIC_LINK, f"{first} first")
            tap_link(c, CLAIMED, f"{first} first, claimed link")

    @case("music-then-always")
    def _(c):
        """The music app verified first, then boppin gets Always through another address."""
        remove(BOPPIN, MUSIC)
        install("music")
        c.facts["music verified after"] = wait_verified(MUSIC, "music.example.com", 60)
        install("boppin-declared")
        time.sleep(25)
        tap_link(c, MUSIC_LINK, "before Always")
        if "esolver" in tap_link(c, OTHER_LINK, "another address"):
            choose(c, "always", "boppin", "always")
        tap_link(c, OTHER_LINK, "another address again")
        tap_link(c, MUSIC_LINK, "after the chooser's Always")
        c.facts["state after Always"] = [state(BOPPIN, ""), state(MUSIC, "")]
        if not state(BOPPIN, "").endswith("always"):
            c.facts["by command"] = approve(BOPPIN, "")
        c.facts["claims after Always"] = claims()
        tap_link(c, MUSIC_LINK, "after the command")


def every_android():
    @case("own-link")
    def _(c):
        """boppin opens a link whose address it was given."""
        remove(BOPPIN, MUSIC)
        install("boppin-declared")
        time.sleep(3)
        c.facts["approved"] = select("music.example.com") if NEW else approve(BOPPIN, "")
        own_links(c)

    @case("scheme")
    def _(c):
        link = "standinmusic:track:1"
        remove(BOPPIN, MUSIC)
        install("music")
        tap_link(c, link, "music app alone")
        install("boppin-declared")
        tap_link(c, link, "boppin beside it")
        choose(c, "just once", "boppin", "just once")
        always(c, link, "Sender's music app")
        tap_link(c, link, "after Always for the music app")
        # The set of apps that take the scheme changes and changes back.
        remove(BOPPIN)
        tap_link(c, link, "boppin removed")
        install("boppin-declared")
        tap_link(c, link, "boppin installed anew")

    @case("apps")
    def _(c):
        remove(BOPPIN, MUSIC)
        install("boppin-declared")
        time.sleep(3)
        c.facts["approved"] = select("music.example.com") if NEW else approve(BOPPIN, "")
        c.facts["apps"] = []

        def try_(name, start, pattern="music.example.com", nth=0, wait=6):
            try:
                key("KEYCODE_HOME")
                time.sleep(1)
                fresh_apps()
                start()
                time.sleep(wait)
                for _ in range(4):
                    nodes = c.look(f"{name}-a")
                    c.picture(f"{name}-a")
                    if find(nodes, pattern):
                        break
                    time.sleep(5)
                found = [n for n in nodes if re.search(pattern, label(n)) and "WebView" not in n["cls"] and (name != "messages" or n["cls"].endswith("TextView")) and "url_bar" not in n.get("id", "") and n["b"][3] - n["b"][1] > 8]
                node = found[nth] if len(found) > nth else read(c.folder / f"{name}-a.png", "music.example|example.com")
                facts = {"app": name, "front": front()}
                c.facts["apps"].append(facts)
                if not node:
                    facts["wrong"] = "no link found"
                    return
                since = len(said_so_far().split("\n"))
                l, t, r, b = node["b"]
                # A link at the end of a message: its last line.
                tap((l + min(100, (r - l) // 2), b - min(30, (b - t) // 2)) if name == "messages" else middle(node))
                time.sleep(2.5)
                facts["after 2.5 s"] = front()
                c.picture(f"{name}-b")
                c.look(f"{name}-b")
                time.sleep(5)
                facts["then"] = front()
                facts["said"] = heard(since)
                c.picture(f"{name}-c")
                c.look(f"{name}-c")
            except Exception as wrong:
                c.facts["apps"].append({"app": name, "wrong": repr(wrong)})

        def messages():
            run(["adb", "emu", "sms", "send", "5551234", "Listen to this " + MUSIC_LINK])
            time.sleep(4)
            sh("am start -W -a android.intent.action.SENDTO -d sms:5551234")
            time.sleep(6)

        def page(path):
            return lambda: sh(f"am start -W -a android.intent.action.VIEW -d http://localhost:8788/{path} com.android.chrome")

        def contact():
            sh("content insert --uri content://com.android.contacts/raw_contacts --bind account_type:n: --bind account_name:n:")
            raw = (re.findall(r"_id=(\d+)", sh("content query --uri content://com.android.contacts/raw_contacts --projection _id")) or ["1"])[-1]
            at = "content insert --uri content://com.android.contacts/data --bind raw_contact_id:i:" + raw
            c.facts["contact"] = sh(f"{at} --bind mimetype:s:vnd.android.cursor.item/name --bind data1:s:Friend") + sh(f"{at} --bind mimetype:s:vnd.android.cursor.item/website --bind 'data1:s:{MUSIC_LINK.replace(":", chr(92) + ":")}'")
            if "not well formed" in c.facts["contact"]:
                # This Android's command takes no colon in a value: the address as a person would type it.
                c.facts["contact"] = sh(f"{at} --bind mimetype:s:vnd.android.cursor.item/website --bind data1:s:music.example.com/track/1")
            one = (re.findall(r"contact_id=(\d+)", sh("content query --uri content://com.android.contacts/raw_contacts --projection contact_id")) or ["1"])[-1]
            c.facts["contact"] += sh(f"am start -W -a android.intent.action.VIEW -d content://com.android.contacts/contacts/{one}")

        try_("stand-in chat", lambda: sh(f"am start -S -W -n de.standin/.Chat --es link '{MUSIC_LINK}'"), wait=3)
        try_("stand-in web view", lambda: sh(f"am start -S -W -n de.standin/.Web --es link '{MUSIC_LINK}'"), wait=5)
        try_("tab in the browser", lambda: sh(f"am start -S -W -n de.standin/.Chat --es link '{MUSIC_LINK}'"), "^Tab in the browser", wait=3)
        try_("tab with no browser named", lambda: sh(f"am start -S -W -n de.standin/.Chat --es link '{MUSIC_LINK}'"), "^Tab with no browser named", wait=3)
        try_("messages", messages)
        try_("chrome page", page("page.html"), "^An https link", wait=14)
        try_("chrome page, new tab", page("page.html?2"), "^In a new tab", wait=6)
        try_("chrome page, script", page("page.html?3"), "^By a script", wait=6)
        try_("chrome page, scheme", page("page.html?4"), "^The app.s own scheme", wait=6)
        try_("contacts", contact)
        if SDK == 26:
            try_("gmail", lambda: sh("am start -W -a android.intent.action.VIEW -d content://de.standin.mail/song.eml -t message/rfc822 com.google.android.gm"), wait=10)

    @case("youtube-music")
    def _(c):
        """The one real music app on the image, with boppin declaring its address too."""
        package = "com.google.android.apps.youtube.music"
        c.facts["installed"] = sh(f"pm path {package}")
        if "package:" not in c.facts["installed"]:
            return
        remove(BOPPIN, MUSIC)
        install("boppin-declared")
        if NEW:
            sh(f"pm verify-app-links --re-verify {package}")
            time.sleep(30)
        c.facts["its state"] = sh(f"pm get-app-links --user 0 {package}") if NEW else claims()
        c.facts["version"] = re.findall(r"versionName=\S+", sh(f"dumpsys package {package}"))
        if NEW:
            node, _ = open_by_default(c, "real")
            add_link(c, "real", node, ["music.youtube.com"])
        tap_link(c, "https://music.youtube.com/watch?v=dQw4w9WgXcQ", "its link", settle=9)


# The AOSP images check addresses themselves, against the runner's server; Google's ask Google.
REAL = "com.google.android.gms" not in sh("pm list packages")
REAL_WAIT = 90 if REAL else 3

setup()
if NEW:
    android_12_and_later()
else:
    android_8_to_11()
every_android()
