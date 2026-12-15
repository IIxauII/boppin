#!/usr/bin/env python3
"""PROTOTYPE for #388, never merged. Drives the throwaway boppin app on an emulator from outside, over adb, as a
person would, and writes down what happened: a picture before, during the wait and after, a recording, the log, and
which screen is in front after each Back. usage: drive.py <out folder> [regex of cases]"""
import base64, json, re, subprocess, sys, threading, time, traceback
from pathlib import Path

OUT = Path(sys.argv[1])
ONLY = re.compile(sys.argv[2] if len(sys.argv) > 2 and sys.argv[2] else ".")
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
    sh(f"log -t WaysIn388 'DRIVER {text}'")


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
    sh(f"log -t WaysIn388 'DRIVER taps {x},{y}'; input tap {x} {y}")


def key(name):
    sh(f"log -t WaysIn388 'DRIVER presses {name}'; input keyevent {name}")


def top():
    said = sh("dumpsys activity activities")
    found = re.search(r"(?:topResumedActivity|mResumedActivity|ResumedActivity)[=:]\s*ActivityRecord\{\S+ \S+ (\S+?)[ }]", said)
    return found.group(1) if found else "?"


def said_so_far():
    return run(["adb", "logcat", "-d", "-v", "epoch", "-s", "WaysIn388"])


def wait_to_hear(pattern, seconds):
    end = time.time() + seconds
    while time.time() < end:
        if re.search(pattern, said_so_far()):
            return True
        time.sleep(0.3)
    return False


SYSTEM = re.compile(r"Background activity|BAL_|START u0|Displayed|ClipboardService|ActivityTaskManager: .*(block|Abort)|abort|Splash|starting window|FATAL|AndroidRuntime|clipboard", re.I)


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
        sh("rm -f /sdcard/388.mp4")
        self.filming = subprocess.Popen(["adb", "shell", f"screenrecord --size {WIDTH // 4 * 2}x{HEIGHT // 4 * 2} --bit-rate 6000000 --time-limit 100 /sdcard/388.mp4"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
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
            run(["adb", "pull", "/sdcard/388.mp4", str(self.folder / "film.mp4")])
        log = run(["adb", "logcat", "-d", "-v", "epoch"])
        (self.folder / "logcat.txt").write_text(log)
        self.facts["notes"] = [l for l in log.split("\n") if " WaysIn388: " in l]
        self.facts["system"] = [l[:400] for l in log.split("\n") if SYSTEM.search(l) and "WaysIn388" not in l and "adbd" not in l][:60]
        results.append(self.facts)
        (OUT / "results.json").write_text(json.dumps(results, indent=1))
        print(json.dumps({k: v for k, v in self.facts.items() if k != "system"}, indent=1)[:6000])
        print("::endgroup::", flush=True)
        return not isinstance(wrong, KeyboardInterrupt)


def link(wait=6000, more=""):
    return f"https://song.example.com/1?w={wait}{more}"


def end_boppin():
    """As Android does when it needs the memory: the process goes, the app isn't force-stopped."""
    sh("am kill de.boppin")
    time.sleep(1)
    if sh("pidof de.boppin").strip():
        sh("run-as de.boppin kill -9 $(pidof de.boppin)")
        time.sleep(1)
    note(f"boppin's process now: {sh('pidof de.boppin').strip() or 'none'}")


def fresh():
    key("KEYCODE_HOME")
    time.sleep(1)
    sh("am force-stop de.standin")
    time.sleep(1)


def chat(url):
    fresh()
    sh(f"am start -W -n de.standin/.Chat --es link '{url}'")
    node, nodes = wait_to_find("Copy link|COPY LINK", 15)
    if not node:
        raise RuntimeError("no chat")
    return nodes


def copy(nodes):
    tap(find(nodes, "(?i)^copy link$"))
    # Android 13 and later show what was copied at the foot of the screen for some seconds.
    time.sleep(9 if SDK >= 33 else 2)


def tile_case(name, tile, wait=6000, more="", cold=False, again=False, during=None):
    if not ONLY.search(name):
        return
    with Case(name) as c:
        if not again:
            copy(chat(link(wait, more)))
        else:
            fresh()
            sh(f"am start -W -n de.standin/.Chat --es link '{link(wait, more)}'")
            time.sleep(3)
        if cold:
            end_boppin()
        c.picture("0-before")
        c.film()
        sh("cmd statusbar expand-settings")
        node, nodes = wait_to_find(f"^boppin {tile}", 12)
        c.picture("1-panel")
        (c.folder / "1-panel.txt").write_text("\n".join(seen(nodes)))
        if node:
            tap(node)
        else:
            c.facts["tile"] = "not found on the panel: clicked by command"
            sh(f"cmd statusbar click-tile de.boppin/.Tile{tile.capitalize()}388")
        waiting(c, during)
        c.after_the_music()


def waiting(c, during=None):
    time.sleep(1.2)
    c.picture("2-waiting-a")
    time.sleep(1)
    c.picture("2-waiting-b")
    c.where("while waiting")
    if during:
        key(during)
        time.sleep(1.5)
        c.picture("2-waiting-after-key")
        c.where(f"while waiting, after {during}")


def share_case(name, wait=6000, more="", cold=False, during=None, entry="Open in my music app"):
    if not ONLY.search(name):
        return
    with Case(name) as c:
        nodes = chat(link(wait, more))
        if cold:
            end_boppin()
        c.picture("0-before")
        c.film()
        tap(find(nodes, "(?i)^share link$"))
        time.sleep(3)
        c.picture("1-sheet")
        c.look("1-sheet")
        # The sheet's app first, then the entry where Android lists an app's entries in a step of their own.
        for step in range(8):
            nodes = eyes()
            node = find(nodes, re.escape(entry)) or find(nodes, "^boppin$", pkg="android|intentresolver|systemui")
            if node:
                found = label(node)
                c.picture(f"1-sheet-found-{step}")
                (c.folder / f"1-sheet-found-{step}.txt").write_text("\n".join(seen(nodes)))
                c.facts.setdefault("tapped", []).append(found)
                tap(node)
                if found != "boppin" or wait_to_hear("SeeThroughShare388 created", 3):
                    break
                time.sleep(1)
            else:
                sh(f"input swipe {WIDTH // 2} {HEIGHT * 3 // 4} {WIDTH // 2} {HEIGHT // 3} 400")
                time.sleep(1.5)
        waiting(c, during)
        c.after_the_music()


def pick_from_the_menu(c, word="(?i)^boppin$"):
    """The menu over selected text is up: boppin in it, or in its overflow."""
    nodes = c.look("1-menu")
    c.picture("1-menu")
    c.facts["menu read from"] = "elements"
    c.facts["menu"] = [label(n) for n in nodes if label(n) and re.search("(?i)copy|paste|share|select all|boppin|open|web search|translate|more options|cut|read aloud", label(n)) and len(label(n)) < 40]
    shot = c.folder / "1-menu.png"
    node = find(nodes, word)
    if not node and not find(nodes, "(?i)^(copy|copy text)$"):
        c.facts["menu read from"] = "picture"
        node = read(shot, word)
    # The app's own bar may have a button of the same name: the menu's is the one nearest the selection.
    dots = [n for n in nodes if re.search("(?i)^more options$|^More$|overflow", label(n))]
    more = dots[0] if dots else None
    copy_ = find(nodes, "(?i)^(copy|copy text)$")
    if dots and copy_:
        more = min(dots, key=lambda n: abs(middle(n)[1] - middle(copy_)[1]))
    elif c.facts["menu read from"] == "picture":
        near = read(shot, "(?i)^(copy|share)$")
        # The three dots, which no text shows: at the menu's right end.
        more = {"b": [c.dots[0] - 20, middle(near)[1] - 20, c.dots[0] + 20, middle(near)[1] + 20], "text": "dots"} if near and getattr(c, "dots", None) else None
    if not node and more:
        c.facts["in the overflow"] = True
        tap(more)
        time.sleep(1.5)
        for step in range(4):
            nodes = c.look(f"1-overflow-{step}")
            c.picture(f"1-overflow-{step}")
            c.facts.setdefault("overflow", []).append([label(n) for n in nodes if label(n) and len(label(n)) < 40][-25:])
            node = find(nodes, word) or read(c.folder / f"1-overflow-{step}.png", word)
            if node:
                break
            l = [n for n in nodes if n.get("scrolls") and re.search("List|Scroll", n["cls"])]
            if not l:
                break
            x, y = middle(l[-1])
            sh(f"input swipe {x} {y + 100} {x} {y - 150} 300")
            time.sleep(1)
    c.facts["boppin in the menu"] = bool(node)
    return node


def hold(x, y):
    sh(f"log -t WaysIn388 'DRIVER holds {x},{y}'; input swipe {x} {y} {x} {y} 900")
    time.sleep(2)


def text_case(name, start, spot, setup=None, backs=2, dots=None):
    """start opens the app, spot finds where to hold, then boppin is picked from the menu over the selection."""
    if not ONLY.search(name):
        return
    with Case(name) as c:
        start()
        time.sleep(3)
        nodes = c.look("0-before")
        c.picture("0-before")
        c.film()
        c.dots = dots
        where = spot(nodes)
        if not where:
            shown = read(c.folder / "0-before.png", "song.example|example.com")
            c.facts["held by"] = "picture"
            where = (shown["b"][0] + (shown["b"][2] - shown["b"][0]) // 2, middle(shown)[1]) if shown else None
        if not where:
            raise RuntimeError("nothing to hold")
        hold(*where)
        node = pick_from_the_menu(c)
        if not node:
            return
        tap(node)
        waiting(c)
        c.facts["opened"] = wait_to_hear("MUSIC opened", 18)
        time.sleep(2)
        c.picture("3-after")
        c.where("after")
        for i in range(backs):
            key("KEYCODE_BACK")
            time.sleep(2)
            c.picture(f"4-back-{i + 1}")
            c.where(f"back {i + 1}")
            if i == 0:
                now = c.look("4-back-1")
                c.facts["selection after back"] = [[label(n)[:60], n["from"], n["to"]] for n in now if n.get("to", -1) > n.get("from", -1) >= 0]


def words(pattern, nth=0):
    def spot(nodes):
        found = [n for n in nodes if re.search(pattern, label(n)) and "WebView" not in n["cls"]]
        if len(found) <= nth:
            return None
        l, t, r, b = found[nth]["b"]
        return l + min((r - l) * 2 // 5, 290), t + min((b - t) // 2, 60)
    return spot


def explore():
    """What the image has: its apps, and who handles messages, mail and the web."""
    (OUT / "packages.txt").write_text(sh("pm list packages"))
    (OUT / "tiles.txt").write_text(sh("settings get secure sysui_qs_tiles") + sh("cmd statusbar help"))
    said = {}
    for what, action in {
        "web": "-a android.intent.action.VIEW -d https://example.org",
        "mail": "-a android.intent.action.SENDTO -d mailto:a@example.org",
        "sms": "-a android.intent.action.SENDTO -d sms:5551234",
        "process text": "-a android.intent.action.PROCESS_TEXT -t text/plain",
        "share text": "-a android.intent.action.SEND -t text/plain",
    }.items():
        said[what] = re.findall(r"^\s*(\S+/\S+)\s*$", sh(f"cmd package query-activities --brief {action}"), re.M)
    (OUT / "handlers.json").write_text(json.dumps(said, indent=1))
    print(json.dumps(said, indent=1))
    return said


def setup():
    sh("settings put global hide_error_dialogs 1")
    sh("settings put system screen_off_timeout 1800000")
    sh("settings put global stay_on_while_plugged_in 3")
    sh("logcat -G 4M")
    sh("svc power stayon true")
    sh("input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard")
    if SDK >= 31:
        print(sh("pm set-app-links --package de.standin 2 music.example.com"), sh("pm get-app-links de.standin"))
    else:
        print(sh("pm set-app-link de.standin always"), sh("pm get-app-link de.standin"))
    print(sh("am start -W -n de.boppin/.MainActivity"))
    time.sleep(4)
    was = sh("settings get secure sysui_qs_tiles").strip()
    if SDK >= 34:
        # Android 17 keeps its own list and drops a change to the setting.
        print(sh("cmd statusbar set-tiles 'custom(de.boppin/.TileStart388),custom(de.boppin/.TileLaunch388),wifi,bt,cell,dnd,airplane,flashlight'"))
    elif "de.boppin" not in was:
        own = "custom(de.boppin/.TileStart388),custom(de.boppin/.TileLaunch388)"
        rest = was if was and was != "null" else "internet,bt,flashlight,dnd"
        sh(f"settings put secure sysui_qs_tiles '{own},{rest}'")
    time.sleep(3)
    print("tiles:", sh("settings get secure sysui_qs_tiles"))
    key("KEYCODE_HOME")
    # The first listing starts the reader and settles the launcher.
    eyes()


def open_sms():
    fresh()
    print(run(["adb", "emu", "sms", "send", "5551234", "Listen to this " + link()]))
    time.sleep(4)
    print(sh("am start -W -a android.intent.action.SENDTO -d sms:5551234"))
    time.sleep(8)


def open_mail():
    fresh()
    run(["adb", "logcat", "-c"])
    folder = OUT / "text-mail"
    said = sh("cmd package query-activities --brief -a android.intent.action.VIEW -d content://de.standin.mail/song.eml -t message/rfc822")
    said += sh("am start -W -a android.intent.action.VIEW -d content://de.standin.mail/song.eml -t message/rfc822 com.google.android.gm")
    for i in range(5):
        time.sleep(2)
        (folder / f"opening-{i}.png").write_bytes(run(["adb", "exec-out", "screencap", "-p"], 30, True))
        said += f"{i}: {top()}\n"
    (folder / "opening.txt").write_text(said + run(["adb", "logcat", "-d", "-v", "epoch"]))
    print(said)
    if "gm/" not in top():
        # What Gmail shows with no account.
        print(sh("am start -W -n com.google.android.gm/.ConversationListActivityGmail"))
        time.sleep(8)
        (folder / "gmail-itself.png").write_bytes(run(["adb", "exec-out", "screencap", "-p"], 30, True))


def twice():
    """A first selection and its menu, closed with Back: the case then selects again."""
    nodes = chat(link())
    hold(*words("song.example.com", 1)(nodes))
    (OUT / "text-second-selection" / "0-first-menu.png").write_bytes(run(["adb", "exec-out", "screencap", "-p"], 30, True))
    key("KEYCODE_BACK")
    time.sleep(1)


def open_chrome():
    fresh()
    sh("echo 'chrome --disable-fre --no-default-browser-check --no-first-run' > /data/local/tmp/chrome-command-line; am set-debug-app --persistent com.android.chrome")
    sh("pm grant com.android.chrome android.permission.POST_NOTIFICATIONS")
    run(["adb", "reverse", "tcp:8788", "tcp:8788"])
    print(sh("am start -W -a android.intent.action.VIEW -d http://localhost:8788/page.html com.android.chrome"))
    time.sleep(15)


def locked_case(name, tile):
    if not ONLY.search(name):
        return
    with Case(name) as c:
        copy(chat(link(4000)))
        print(sh("locksettings set-pin 1234"))
        try:
            key("KEYCODE_SLEEP")
            time.sleep(3)
            key("KEYCODE_WAKEUP")
            time.sleep(3)
            c.picture("0-before")
            c.film()
            sh("cmd statusbar expand-settings")
            node, nodes = wait_to_find(f"^boppin {tile}", 12)
            c.picture("1-panel")
            c.facts["tile"] = bool(node)
            if node:
                tap(node)
            else:
                sh(f"cmd statusbar click-tile de.boppin/.Tile{tile.capitalize()}388")
            time.sleep(3)
            c.picture("2-asks-to-unlock")
            c.look("2-asks-to-unlock")
            c.facts["created before the unlock"] = "SeeThroughTile388 created" in said_so_far()
            note("types the PIN")
            sh("input text 1234")
            sh("input keyevent KEYCODE_ENTER")
            time.sleep(2)
            c.picture("2-waiting-a")
            c.where("after the unlock")
            c.after_the_music(backs=1)
        finally:
            print(sh("locksettings clear --old 1234"))
            sh("input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard")


def control_case(name):
    if not ONLY.search(name):
        return
    with Case(name) as c:
        sh("am start -W -n de.boppin/.MainActivity")
        time.sleep(2)
        fresh()
        time.sleep(20)
        c.film()
        sh("am broadcast -n de.boppin/.LateStart388")
        c.facts["opened"] = wait_to_hear("MUSIC opened", 6)
        c.picture("3-after")
        c.where("after")


def main():
    setup()
    explore()
    tile_case("tile-start-cold", "start", cold=True)
    tile_case("tile-start-same-link-again", "start", again=True)
    tile_case("tile-start-9500", "start", wait=9500)
    tile_case("tile-start-300", "start", wait=300)
    tile_case("tile-start-same-task", "start", more="&t=same")
    tile_case("tile-start-back-in-wait", "start", wait=9000, during="KEYCODE_BACK")
    tile_case("tile-start-home-in-wait", "start", wait=9000, during="KEYCODE_HOME")
    if SDK >= 34:
        tile_case("tile-launch-cold", "launch", cold=True)
        tile_case("tile-launch-warm", "launch")
    share_case("share-cold", cold=True)
    share_case("share-9500", wait=9500)
    share_case("share-same-task", more="&t=same")
    share_case("share-back-in-wait", wait=9000, during="KEYCODE_BACK")
    share_case("share-home-in-wait", wait=9000, during="KEYCODE_HOME")
    chat_ = lambda more="": (lambda: chat(link(6000, more)))
    text_case("text-selectable", chat_(), words("song.example.com", 1))
    text_case("text-selectable-same-task", chat_("&t=same"), words("song.example.com", 1))
    text_case("text-field", chat_(), words("song.example.com", 2))
    text_case("text-plain-message", chat_(), words("song.example.com", 0))
    text_case("text-web-view", lambda: (fresh(), sh(f"am start -W -n de.standin/.Web --es link '{link()}'")), words("song.example.com"), dots=(734, 0))
    text_case("text-compose", lambda: (fresh(), sh(f"am start -W -n de.boppin/.ComposeText388 --es link '{link()}'")), words("song.example.com"))
    text_case("text-chrome", open_chrome, words("song.example.com", 0))
    text_case("text-messages", open_sms, words("song.example.com", 0))
    text_case("text-mail", open_mail, lambda nodes: None)
    text_case("text-second-selection", twice, words("song.example.com", 1))
    control_case("control-no-window")
    locked_case("tile-start-locked", "start")
    if SDK >= 34:
        locked_case("tile-launch-locked", "launch")


main()
