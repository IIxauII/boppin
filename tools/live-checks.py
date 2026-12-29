#!/usr/bin/env python3
import json, re, subprocess, sys, tempfile, time, os, urllib.parse
from html.parser import HTMLParser

args = sys.argv[1:]
base = args.pop(0)
pin = []
if args and args[0] == "--pin":
    host = urllib.parse.urlparse(base).hostname
    pin = ["--resolve", f"{host}:443:{args[1]}"]
    args = args[2:]
links = dict(zip(["spotify", "apple", "deezer"], args))
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15"
results = {}

def catalog_apps():
    source = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "libs", "catalog", "src", "catalog.ts")).read()
    catalog = re.search(r"export const CATALOG\b.*?\n\];", source, re.S)
    apps = re.findall(r'\bid: "(\w+)"', catalog.group(0)) if catalog else []
    if not apps or len(set(apps)) != len(apps):
        sys.exit(f"could not read the music app ids from libs/catalog/src/catalog.ts: {apps}")
    return apps

MUSIC_APPS = catalog_apps()

def catalog_mismatch(buttons):
    names = [b["music_app"] for b in buttons]
    problems = {
        "missing": sorted(set(MUSIC_APPS) - set(names)),
        "not in the Catalog": sorted(set(names) - set(MUSIC_APPS)),
        "twice": sorted({n for n in names if names.count(n) > 1}),
        "no https link": [b["music_app"] for b in buttons if not b["url"].startswith("https://")],
    }
    return "; ".join(f"{what} {apps}" for what, apps in problems.items() if apps)

def curl(url, *extra, pinned=True, ua=UA, max_time="45"):
    cmd = ["curl", "-s", "--max-time", max_time, "-D", "-", "-A", ua] + (pin if pinned else []) + list(extra) + ["--", url]
    raw = subprocess.run(cmd, capture_output=True, text=True).stdout
    head, _, body = raw.partition("\n\n")
    lines = head.split("\n")
    parts = lines[0].split() if lines else []
    status = int(parts[1]) if len(parts) > 1 and parts[1].isdigit() else 0
    headers = {}
    for l in lines[1:]:
        if ":" not in l:
            continue
        k, _, v = l.partition(":")
        headers.setdefault(k.strip().lower(), []).append(v.strip())
    return status, headers, body

def header(headers, name):
    values = headers.get(name, [])
    return values[0] if values else None

def ok(n, name, passed, detail):
    results.setdefault(n, []).append(passed)
    print(f"[{'PASS' if passed else 'FAIL'}] check {n} · {name}: {detail}")

def post(link):
    st, h, body = curl(f"{base}/api/v1/bops", "-X", "POST", "-H", "Content-Type: application/json", "--data-binary", json.dumps({"text": link}))
    try:
        sid = json.loads(body)["bop"]["id"]
    except (ValueError, KeyError, TypeError):
        sid = None
    return st, h, sid

class Elements(HTMLParser):
    VOID = {"area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"}

    def __init__(self, page):
        super().__init__()
        self.found, self.open = [], []
        self.feed(page)
        self.close()

    def handle_starttag(self, tag, attrs):
        attrs = {name: value or "" for name, value in attrs}
        element = {"tag": tag, "attrs": attrs, "classes": attrs.get("class", "").split(), "text": "", "inside": list(self.open)}
        self.found.append(element)
        if tag not in self.VOID:
            self.open.append(element)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in self.VOID:
            self.open.pop()

    def handle_endtag(self, tag):
        while any(element["tag"] == tag for element in self.open):
            if self.open.pop()["tag"] == tag:
                break

    def handle_data(self, data):
        for element in self.open:
            element["text"] += data

    def all(self, tag, *classes, inside=None, **attrs):
        wanted = {name.replace("_", "-"): value for name, value in attrs.items()}
        return [e for e in self.found if e["tag"] == tag and set(classes) <= set(e["classes"])
                and (inside is None or any(inside in outer["classes"] for outer in e["inside"]))
                and all(e["attrs"].get(name) == value for name, value in wanted.items())]

def text_of(elements):
    return " ".join(elements[0]["text"].split()) if elements else None

def attr_of(elements, name):
    return elements[0]["attrs"].get(name) if elements else None

def bop_page(sid):
    st, _, page = curl(f"{base}/s/{sid}")
    elements = Elements(page)
    buttons = [{"music_app": b["attrs"].get("data-music-app", ""), "search": "is-search" in b["classes"], "url": b["attrs"].get("href", "")} for b in elements.all("a", "music-app")]
    return {"status": st, "title": text_of(elements.all("h1", "title")), "artist": text_of(elements.all("p", "artist")),
            "cover": attr_of(elements.all("img", inside="art"), "src"), "buttons": buttons, "looking": attr_of(elements.all("body"), "data-live") is not None}

def after_look(sid):
    # Apple's link is found only after the paste's answer.
    for _ in range(20):
        shown = bop_page(sid)
        if not shown["looking"]:
            return shown
        time.sleep(2)
    return shown

shares = {}
print(f"== {base} {' '.join(pin)}")
for svc, link in links.items():
    st, h, sid = post(link)
    if not re.fullmatch(r"[0-9A-Za-z]{8}", sid or ""):
        ok(1, svc, False, f"POST /api/v1/bops -> {st}, bop id {sid!r}"); continue
    st2, _, page = curl(f"{base}/s/{sid}?made=1")
    short = f"{base}/s/{sid}"
    shown = bool(Elements(page).all("button", "filled", data_copy=short))
    shares[svc] = sid
    ok(1, svc, st == 200 and st2 == 200 and shown, f"POST /api/v1/bops -> {st} bop {sid} (cache {header(h, 'x-boppin-cache')}, upstream calls {header(h, 'x-boppin-upstream-calls')}); bop page {st2} with Copy filled for {short}: {shown}")

pages = {svc: after_look(sid) for svc, sid in shares.items()}

for svc, sid in shares.items():
    d = pages[svc]
    names = [b["music_app"] + ("(search)" if b["search"] else "") for b in d["buttons"]]
    cs = None
    if d["cover"]:
        cs = subprocess.run(["curl", "-s", "-o", "/dev/null", "-w", "%{http_code} %{content_type}", "--max-time", "20", "--", d["cover"]], capture_output=True, text=True).stdout
    mismatch = catalog_mismatch(d["buttons"])
    passed = d["status"] == 200 and bool(d["title"]) and bool(d["artist"]) and bool(cs and cs.startswith("200 image/")) and not mismatch
    ok(2, svc, passed, f"GET /s/{sid} -> {d['status']}; title={d['title']!r} artist={d['artist']!r} cover={cs} buttons={names}" + (f"; against the Catalog's {len(MUSIC_APPS)} music apps: {mismatch}" if mismatch else ", one per Catalog music app"))

for svc, sid in shares.items():
    d = pages[svc]
    by = {b["music_app"]: b for b in d["buttons"]}
    # Music apps add bracketed notes and suffixes such as " - 2013 Remaster" to the same song's title.
    norm = lambda text: re.sub(r"[^a-z0-9]+", " ", re.sub(r"\s-\s[^-]*\b(remaster(ed)?|edit|version|mix|mono|stereo)\b.*$", "", re.sub(r"[(\[].*?[)\]]", "", (text or "").lower()))).strip()
    first_artist = norm(d["artist"]).split(" ")[0]
    dz = by.get("deezer", {"search": True, "url": None})
    if dz["search"] or not dz["url"]:
        ok(3, f"{svc}/deezer", False, f"only a search link: {dz['url']}")
    else:
        tid = urllib.parse.urlparse(dz["url"]).path.rstrip("/").rsplit("/", 1)[-1]
        raw_dz = subprocess.run(["curl", "-s", "--max-time", "20", "--", f"https://api.deezer.com/track/{tid}"], capture_output=True, text=True).stdout
        try:
            t = json.loads(raw_dz)
        except (json.JSONDecodeError, TypeError):
            t = None
        if not isinstance(t, dict):
            ok(3, f"{svc}/deezer", False, f"{dz['url']} -> Deezer returned invalid JSON")
        else:
            artist_obj = t.get("artist") if isinstance(t.get("artist"), dict) else {}
            same = bool(first_artist) and norm(t.get("title")) == norm(d["title"]) and first_artist in norm(artist_obj.get("name"))
            ok(3, f"{svc}/deezer", same, f"{dz['url']} -> Deezer says {t.get('title')!r} by {artist_obj.get('name')!r}, ISRC {t.get('isrc')} (page: {d['title']!r} by {d['artist']!r})")
    ap = by.get("apple", {"search": True, "url": None})
    if ap["search"] or not ap["url"]:
        ok(3, f"{svc}/apple", False, f"only a search link: {ap['url']}")
    else:
        ap_parsed = urllib.parse.urlparse(ap["url"])
        tid = urllib.parse.parse_qs(ap_parsed.query).get("i", [ap_parsed.path.rstrip("/").rsplit("/", 1)[-1]])[0]
        song = subprocess.run(["curl", "-sL", "--max-time", "30", "-A", "boppin-check/1.0", "--", f"https://music.apple.com/de/song/{tid}"], capture_output=True, text=True).stdout
        ld = re.search(r'<script[^>]*application/ld\+json[^>]*>(.*?)</script>', song, re.S)
        name = artist = dur = None
        if ld:
            try:
                parsed = json.loads(ld.group(1))
            except (json.JSONDecodeError, TypeError):
                parsed = None
            if isinstance(parsed, list):
                j = next((item for item in parsed if isinstance(item, dict) and ("audio" in item or "name" in item)), None)
            elif isinstance(parsed, dict):
                j = parsed
            else:
                j = None
            if j is not None:
                name = j.get("name")
                audio = j.get("audio") if isinstance(j.get("audio"), dict) else {}
                by_artist = audio.get("byArtist") if isinstance(audio.get("byArtist"), list) else []
                artist = ", ".join(a.get("name", "") for a in by_artist if isinstance(a, dict))
                dur = audio.get("duration")
        same = bool(name) and bool(first_artist) and norm(name) == norm(d["title"]) and first_artist in norm(artist)
        ok(3, f"{svc}/apple", same, f"{ap['url']} -> Apple's page for track {tid} says {name!r} by {artist!r}, {dur} (page: {d['title']!r} by {d['artist']!r})")

for svc, sid in shares.items():
    real = [b for b in pages[svc]["buttons"] if not b["search"] and b["music_app"] != svc]
    if not real:
        ok(4, svc, False, "no other service has a real track link for this share"); continue
    target, want = real[0]["music_app"], real[0]["url"]
    with tempfile.TemporaryDirectory() as tmp:
        jar = os.path.join(tmp, "cookies")
        st, h, _ = curl(f"{base}/s/{sid}?music-app={target}", "-c", jar)
        st2, h2, _ = curl(f"{base}/s/{sid}", "-b", jar)
    cookies = h.get("set-cookie", [])
    passed = st == 302 and any(f"saved-music-app={target}" in c for c in cookies) and st2 == 302 and header(h2, "location") == want
    ok(4, svc, passed, f"GET /s/{sid}?music-app={target} -> {st}, Set-Cookie: {cookies}; second GET /s/{sid} with cookie -> {st2} Location: {header(h2, 'location')}")

for name, ua in [("iMessage", "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_11_1) AppleWebKit/601.2.4 (KHTML, like Gecko) Version/9.0.1 Safari/601.2.4 facebookexternalhit/1.1 Facebot Twitterbot/1.0"), ("WhatsApp", "WhatsApp/2.23.20.0 A")]:
    for svc, sid in shares.items():
        st, _, page = curl(f"{base}/s/{sid}", "-H", "Cookie: saved-music-app=deezer", ua=ua, max_time="30")
        elements = Elements(page)
        og = {k: attr_of(elements.all("meta", property=f"og:{k}"), "content") for k in ("title", "image", "url")}
        passed = st == 200 and all(og.values()) and og["url"] == f"{base}/s/{sid}"
        ok(5, f"{name}/{svc}", passed, f"GET /s/{sid} (UA {name}, Cookie saved-music-app=deezer) -> {st}; og:title={og['title']!r} og:image={og['image']} og:url={og['url']}")

for svc, sid in shares.items():
    st, h, again = post(links[svc] + ("&" if "?" in links[svc] else "?") + "utm_source=again")
    passed = st == 200 and again == sid and header(h, "x-boppin-cache") == "HIT" and header(h, "x-boppin-upstream-calls") == "0"
    ok(6, svc, passed, f"POST again -> {st} bop {again} X-Boppin-Cache: {header(h, 'x-boppin-cache')} X-Boppin-Upstream-Calls: {header(h, 'x-boppin-upstream-calls')}")

print("SUMMARY " + " ".join(f"{n}:{'PASS' if all(v) else 'FAIL'}" for n, v in sorted(results.items())) + " ids=" + json.dumps(shares))
sys.exit(0 if len(results) == 6 and all(all(v) for v in results.values()) else 1)
