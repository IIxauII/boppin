#!/usr/bin/env python3
"""PROTOTYPE for #390, never merged. Drives an emulator from outside, over adb, as a person would: taken from #388's."""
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
    sh(f"log -t WaysIn390 'DRIVER {text}'")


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
    sh(f"log -t WaysIn390 'DRIVER taps {x},{y}'; input tap {x} {y}")


def key(name):
    sh(f"log -t WaysIn390 'DRIVER presses {name}'; input keyevent {name}")


def top():
    said = sh("dumpsys activity activities")
    found = re.search(r"(?:topResumedActivity|mResumedActivity|ResumedActivity)[=:]\s*ActivityRecord\{\S+ \S+ (\S+?)[ }]", said)
    return found.group(1) if found else "?"


def said_so_far():
    return run(["adb", "logcat", "-d", "-v", "epoch", "-s", "WaysIn390"])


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
        sh("rm -f /sdcard/390.mp4")
        self.filming = subprocess.Popen(["adb", "shell", f"screenrecord --size {WIDTH // 4 * 2}x{HEIGHT // 4 * 2} --bit-rate 6000000 --time-limit 100 /sdcard/390.mp4"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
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
            run(["adb", "pull", "/sdcard/390.mp4", str(self.folder / "film.mp4")])
        log = run(["adb", "logcat", "-d", "-v", "epoch"])
        (self.folder / "logcat.txt").write_text(log)
        self.facts["notes"] = [l for l in log.split("\n") if " WaysIn390: " in l]
        self.facts["system"] = [l[:400] for l in log.split("\n") if SYSTEM.search(l) and "WaysIn390" not in l and "adbd" not in l][:60]
        results.append(self.facts)
        (OUT / "results.json").write_text(json.dumps(results, indent=1))
        print(json.dumps({k: v for k, v in self.facts.items() if k != "system"}, indent=1)[:6000])
        print("::endgroup::", flush=True)
        return not isinstance(wrong, KeyboardInterrupt)


