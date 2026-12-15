#!/usr/bin/env python3
"""PROTOTYPE for #390, never merged. Firefox for Android with the throwaway extension in it: a song link is tapped in
the stand-in chat, and what becomes of it is written down. usage: drive.py <out folder> <regex of cases> <extension.xpi>"""
import base64, json, re, socket, sys, time
from pathlib import Path
from urllib.parse import urlencode

sys.argv[2:] = sys.argv[2:] or ["."]
from emulator import *  # noqa: F403

XPI = Path(sys.argv[3])
FIREFOX = "org.mozilla.firefox"
NOTES = OUT / "notes.jsonl"
SENDER = "http://10.0.2.2"
BOPPIN = "http://localhost:8788"


class Marionette:
    """Firefox's own remote protocol, only to add the extension."""
    def __init__(self, seconds=90):
        end = time.time() + seconds
        while True:
            try:
                self.socket = socket.create_connection(("127.0.0.1", 2828), 5)
                self.socket.settimeout(30)
                self.rest = b""
                print("marionette:", self.read())
                break
            except Exception as wrong:
                if time.time() > end:
                    raise
                print("waiting for marionette:", wrong)
                time.sleep(2)
        self.last = 0

    def read(self):
        while b":" not in self.rest:
            self.more()
        size, self.rest = self.rest.split(b":", 1)
        while len(self.rest) < int(size):
            self.more()
        said, self.rest = self.rest[:int(size)], self.rest[int(size):]
        return json.loads(said)

    def more(self):
        data = self.socket.recv(65536)
        if not data:
            raise RuntimeError("marionette closed")
        self.rest += data

    def send(self, name, parameters=None):
        self.last += 1
        body = json.dumps([0, self.last, name, parameters or {}]).encode()
        self.socket.sendall(str(len(body)).encode() + b":" + body)
        while True:
            said = self.read()
            if isinstance(said, list) and said[1] == self.last:
                if said[2]:
                    raise RuntimeError(f"{name}: {said[2]}")
                return said[3]


def heard(c):
    if not NOTES.exists():
        return []
    return [n for n in map(json.loads, NOTES.read_text().splitlines()) if n.get("c") == c]


def welcome(c):
    """Firefox's own first screens, answered with the least."""
    for i in range(12):
        nodes = c.look(f"3-welcome-{i}")
        c.picture(f"3-welcome-{i}")
        node = next((n for n in (find(nodes, w) for w in (r"^OK$", r"(?i)^(not now|skip|no thanks|maybe later|cancel)$", r"(?i)^(continue|save and continue|start browsing|save and start browsing|get started|done|close|got it)$")) if n), None)
        c.facts.setdefault("welcome", []).append(label(node) if node else [label(n)[:40] for n in nodes if label(n) and "systemui" not in n["pkg"]][:12])
        if not node:
            return
        tap(node)
        time.sleep(2.5)


def diagnose(name):
    """What Firefox itself holds of the extension, and what its console says about it."""
    with Case(name) as c:
        firefox = Marionette(30)
        firefox.send("WebDriver:NewSession", {})
        try:
            firefox.send("Marionette:SetContext", {"value": "chrome"})
            c.facts["firefox"] = firefox.send("WebDriver:ExecuteScript", {"args": [], "script": """
              const p = WebExtensionPolicy.getByID("prototype390@boppin.test");
              const page = Services.io.newURI("http://10.0.2.2/track/1?c=x");
              return {
                active: p?.active, root: p?.extension?.rootURI?.spec, origins: p?.allowedOrigins.patterns.map((x) => x.pattern),
                scripts: p?.contentScripts.map((s) => ({ matches: s.matches.patterns.map((x) => x.pattern), js: [...s.jsPaths], hit: s.matchesURI(page) })),
                said: Services.console.getMessageArray().map(String).filter((m) => /boppin|moz-extension|10\\.0\\.2\\.2|content\\.js|xpi/.test(m)).slice(-40).map((m) => m.slice(0, 400)),
              };"""})
        except Exception as wrong:
            c.facts["firefox"] = str(wrong)
        firefox.send("WebDriver:DeleteSession")
        firefox.socket.close()


def setup():
    sh("settings put global hide_error_dialogs 1")
    sh("settings put system screen_off_timeout 1800000")
    sh("settings put global stay_on_while_plugged_in 3")
    sh("logcat -G 8M")
    sh("input keyevent KEYCODE_WAKEUP; wm dismiss-keyguard")
    run(["adb", "reverse", "tcp:8788", "tcp:8788"])
    run(["adb", "forward", "tcp:2828", "tcp:2828"])
    if SDK >= 31:
        print(sh("pm set-app-links --package de.standin 2 example.com"), sh("pm get-app-links de.standin"))
    print(sh(f"cmd role add-role-holder android.app.role.BROWSER {FIREFOX} 0"), sh("cmd role get-role-holders android.app.role.BROWSER"))
    config = OUT / "config.yaml"
    config.write_text("args:\n  - --marionette\n  - -remote-allow-system-access\nenv:\n  MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: 1\nprefs:\n  marionette.port: 2828\n  remote.prefs.recommended: false\n")
    run(["adb", "push", str(config), f"/data/local/tmp/{FIREFOX}-geckoview-config.yaml"])
    print(sh(f"am set-debug-app --persistent {FIREFOX}"))
    print(sh(f"am start -W -a android.intent.action.VIEW -c android.intent.category.BROWSABLE -d {SENDER}/ready -p {FIREFOX}"))
    time.sleep(15)
    with Case("setup") as c:
        c.picture("1-first-page")
        c.look("1-first-page")
        firefox = Marionette()
        session = firefox.send("WebDriver:NewSession", {})
        c.facts["browser"] = session["capabilities"].get("browserVersion")
        run(["adb", "push", str(XPI), "/data/local/tmp/boppin.xpi"])
        sh("chmod 644 /data/local/tmp/boppin.xpi")
        c.facts["added"] = firefox.send("Addon:Install", {"path": "/data/local/tmp/boppin.xpi", "temporary": True})
        time.sleep(4)
        c.picture("2-added")
        c.look("2-added")
        # The rest is driven from outside, with no remote session open.
        firefox.send("WebDriver:DeleteSession")
        firefox.socket.close()
        welcome(c)
    print(sh("pm list packages -f org.mozilla"), sh(f"dumpsys package {FIREFOX} | grep version"))


QUESTION = r"(?i)another app|leave|open in|would you like|external|confirm"


def inside(c, link, answers=None, wait=8):
    """A link tapped on a page of a tab that Firefox itself opened."""
    if not ONLY.search(c):
        return
    with Case(c) as at:
        sh("am force-stop de.standin")
        key("KEYCODE_HOME")
        sh(f"am start -W -n {FIREFOX}/org.mozilla.fenix.HomeActivity")
        time.sleep(3)
        node, _ = wait_to_find("^New tab$", 8)
        if node:
            tap(node)
            time.sleep(2.5)
        # The field itself, level with the tabs button: its label also covers the search engines' menu.
        node, nodes = wait_to_find(r"(?i)tabs open", 8)
        at.look("0-new-tab")
        if not node:
            key("KEYCODE_BACK")
            node, nodes = wait_to_find(r"(?i)tabs open", 8)
        tap((WIDTH * 2 // 5, middle(node)[1]))
        time.sleep(2.5)
        for letter in "10.0.2.2/links":
            sh(f"input text '{letter}'")
        time.sleep(1)
        at.picture("0-typed")
        key("KEYCODE_ENTER")
        node, nodes = wait_to_find(f"^{link}$", 15)
        at.picture("0-links")
        if not node:
            at.look("0-links")
            raise RuntimeError("no page of links")
        at.film()
        tap(node)
        began = time.time()
        for i in range(1, 5):
            at.picture(f"1-{i}")
            time.sleep(0.4)
        time.sleep(max(0, wait - (time.time() - began)))
        at.picture("2-settled")
        at.where("settled")
        nodes = at.look("2-settled")
        for i, answer in enumerate(answers or []):
            node = find(nodes, answer)
            at.facts.setdefault("pressed", []).append([answer, label(node) if node else "not there"])
            if not node:
                break
            tap(node)
            time.sleep(3.5)
            at.picture(f"3-answered-{i + 1}")
            at.where(f"after {label(node)}")
            nodes = at.look(f"3-answered-{i + 1}")
        at.facts["opened"] = wait_to_hear("MUSIC opened", 1)
        key("KEYCODE_BACK")
        time.sleep(3)
        at.picture("4-back-1")
        at.where("back 1")
        at.look("4-back-1")
        at.facts["heard"] = heard(c)


INSIDE = [("app-link", "app link"), ("rule", "rule"), ("rule-boppin", "rule through boppin"), ("content", "content script"), ("tabs", "background script"),
          ("content-boppin", "through boppin"), ("scheme", "content scheme"), ("scheme-tabs", "background scheme")]


def case(c, path, more=None, button="^Open link$", answers=None, backs=1, wait=7, typed=False, tap_page=None):
    """answers: what to press, one after the other, on what Firefox asks."""
    if not ONLY.search(c):
        return
    with Case(c) as at:
        url = path if path.startswith("http") else f"{SENDER}{path}?{urlencode({'c': c, **(more or {})})}"
        at.facts["url"] = url
        key("KEYCODE_HOME")
        time.sleep(1)
        sh("am force-stop de.standin")
        if not typed:
            sh(f"am start -W -n de.standin/.Chat --es link '{url}'")
            node, _ = wait_to_find(button, 15)
            at.picture("0-chat")
        at.film()
        if typed:
            sh(f"am start -W -n {FIREFOX}/org.mozilla.fenix.HomeActivity")
            time.sleep(3)
            node, _ = wait_to_find(r"(?i)search or enter address|10\.0\.2\.2|localhost|example\.com", 10)
            tap(node)
            time.sleep(2)
            sh(f"input text '{url}'")
            time.sleep(1)
            at.picture("0-typed")
            key("KEYCODE_ENTER")
        else:
            tap(node)
        began = time.time()
        for i in range(1, 5):
            at.picture(f"1-{i}")
            time.sleep(0.4)
        if tap_page:
            node, _ = wait_to_find(tap_page, 12)
            tap(node)
        time.sleep(max(0, wait - (time.time() - began)))
        at.picture("2-settled")
        at.where("settled")
        nodes = at.look("2-settled")
        for i, answer in enumerate(answers or []):
            node = find(nodes, answer)
            at.facts.setdefault("pressed", []).append([answer, label(node) if node else "not there"])
            if not node:
                break
            tap(node)
            time.sleep(3.5)
            at.picture(f"3-answered-{i + 1}")
            at.where(f"after {label(node)}")
            nodes = at.look(f"3-answered-{i + 1}")
        at.facts["opened"] = wait_to_hear("MUSIC opened", 1)
        for i in range(backs):
            key("KEYCODE_BACK")
            time.sleep(3)
            at.picture(f"4-back-{i + 1}")
            at.where(f"back {i + 1}")
            at.look(f"4-back-{i + 1}")
        at.facts["heard"] = heard(c)


def song(c):
    return f"https://example.com/song/1?c={c}"


def known(c, to=None, **more):
    return {"how": "known", "to": to or song(c), **more}


OPEN, CANCEL = r"(?i)^open( in .*)?$|^leave", r"(?i)^cancel$|^stay"


def settings_screen():
    """What Open links in apps says, as Firefox comes."""
    if not ONLY.search("settings"):
        return
    with Case("settings") as at:
        sh(f"am start -W -n {FIREFOX}/org.mozilla.fenix.HomeActivity")
        time.sleep(3)
        for i, word in enumerate([r"(?i)more options|^(main )?menu|^highlighted", r"(?i)^settings$"]):
            node, nodes = wait_to_find(word, 8)
            at.look(f"1-{i}")
            at.picture(f"1-{i}")
            if not node:
                raise RuntimeError(f"no {word}")
            tap(node)
            time.sleep(2)
        for i in range(8):
            nodes = at.look(f"2-{i}")
            at.picture(f"2-{i}")
            node = find(nodes, r"(?i)open links in apps")
            if node:
                tap(node)
                time.sleep(2)
                at.look("3-open-links")
                at.picture("3-open-links")
                always, _ = wait_to_find(r"(?i)^always", 4)
                tap(always)
                time.sleep(1)
                at.look("4-always")
                at.picture("4-always")
                key("KEYCODE_HOME")
                return
            sh(f"input swipe {WIDTH // 2} {HEIGHT * 3 // 4} {WIDTH // 2} {HEIGHT // 3} 500")
            time.sleep(1)


setup()
case("none", "/track/1")
case("known-start", "/track/1", known("known-start"), answers=[OPEN])
diagnose("diagnosed")
case("known-start-cancel", "/track/1", known("known-start-cancel"), answers=[CANCEL])
case("known-load", "/track/1", known("known-load", at="load"), answers=[OPEN])
case("own-start", "/track/1", {"how": "own", "wait": 1500}, answers=[OPEN], wait=9)
case("own-href", "/track/1", {"how": "own", "wait": 1500, "by": "href"}, answers=[OPEN], wait=9)
case("own-tabs", "/track/1", {"how": "own", "wait": 1500, "by": "tabs"}, answers=[OPEN], wait=9)
case("page-own-script", "/track/1", {"own": song("page-own-script")}, answers=[OPEN])
case("page-tapped", "/track/1", {"tap": song("page-tapped")}, answers=[OPEN], tap_page="^Open the link$")
case("rule-direct", "/direct/1", answers=[OPEN])
case("rule-boppin-no-cookie", "/bounced/1", {"wait": 1500}, wait=9)
case("picked", f"{BOPPIN}/settings?c=picked")
case("rule-boppin", "/bounced/1", {"wait": 1500}, answers=[OPEN], wait=9)
case("content-boppin", "/track/1", {"how": "via-boppin", "wait": 1500}, answers=[OPEN], wait=9)
case("mine", "/track/1", {"how": "mine", "wait": 1500}, answers=[OPEN], wait=9)
case("scheme-content", "/track/1", known("scheme-content", "standin-music://song/1"), answers=[OPEN])
case("scheme-tabs", "/track/1", known("scheme-tabs", "standin-music://song/2", by="tabs"), answers=[OPEN])
case("scheme-missing", "/track/1", known("scheme-missing", "nothere-music://song/3"))
case("typed", "/track/1", known("typed"), answers=[OPEN], typed=True)
case("chat-tab-none", "/track/1", button="^Open in a tab")
case("chat-tab-known", "/track/1", known("chat-tab-known"), button="^Open in a tab", answers=[OPEN], backs=2)
case("chat-tab-own", "/track/1", {"how": "own", "wait": 1500}, button="^Open in a tab", answers=[OPEN], backs=2, wait=9)
case("chat-tab-rule-boppin", "/bounced/1", {"wait": 1500}, button="^Open in a tab", answers=[OPEN], backs=2, wait=9)
case("song-link-itself", song("song-link-itself"))
inside("inside-rule-cancel", "rule", [CANCEL])
if not (results and results[-1].get("tops")):
    sys.exit("the page of links didn't open, so nothing more is tried")
for name, link in INSIDE:
    inside(f"inside-{name}", link, [OPEN])
settings_screen()
for name, link in INSIDE:
    inside(f"always-inside-{name}", link)
# With Firefox's own setting on Always, which a person has to change themselves.
case("always-known-start", "/track/1", known("always-known-start"))
case("always-own-start", "/track/1", {"how": "own", "wait": 1500}, wait=9)
case("always-own-tabs", "/track/1", {"how": "own", "wait": 1500, "by": "tabs"}, wait=9)
case("always-content-boppin", "/track/1", {"how": "via-boppin", "wait": 1500}, wait=9)
case("always-scheme-content", "/track/1", known("always-scheme-content", "standin-music://song/8"))


def install_prompt():
    """What a person is asked when they add the extension: in Firefox Nightly, which can take an unsigned one."""
    if not ONLY.search("install-prompt") or len(sys.argv) < 5:
        return
    nightly = "org.mozilla.fenix"
    with Case("install-prompt") as at:
        print(run(["adb", "install", "-r", "-g", sys.argv[4]], 180))
        config = OUT / "nightly.yaml"
        config.write_text("args: []\nprefs:\n  xpinstall.signatures.required: false\n  extensions.langpacks.signatures.required: false\n")
        run(["adb", "push", str(config), f"/data/local/tmp/{nightly}-geckoview-config.yaml"])
        sh(f"am set-debug-app --persistent {nightly}")
        sh(f"am start -W -a android.intent.action.VIEW -d {SENDER}/track/1 -p {nightly}")
        time.sleep(12)
        welcome(at)
        sh(f"am start -W -a android.intent.action.VIEW -d {SENDER}/boppin.xpi -p {nightly}")
        for i in range(5):
            time.sleep(4)
            nodes = at.look(f"5-asked-{i}")
            at.picture(f"5-asked-{i}")
            node = find(nodes, r"(?i)^(continue to installation|allow|add|ok)$")
            at.facts.setdefault("asked", []).append([label(n) for n in nodes if label(n) and "systemui" not in n["pkg"]][:30])
            if node:
                tap(node)


install_prompt()
