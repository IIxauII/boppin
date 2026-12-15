#!/usr/bin/env python3
"""PROTOTYPE for #389, never merged. Stands for boppin.de and the stand-in music apps' sites: their assetlinks.json, for
Android's own check, and a page for everything else. usage: server.py <cert> <key> <fingerprint> <log>"""
import json, ssl, sys, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

cert, key, fingerprint, log = sys.argv[1:5]
OWNERS = {"boppin.de": "de.boppin", "music.example.com": "de.music", "saved.example.com": "de.saved"}
LINK = "https://music.example.com/track/1"
PAGE = f"""<!doctype html><meta name=viewport content="width=device-width"><title>A page</title>
<body style="font:20px sans-serif;padding:24px"><p>A page of links</p>
<p style="margin:48px 0"><a href="{LINK}">An https link</a></p>
<p style="margin:48px 0"><a href="{LINK}?tab" target="_blank">In a new tab</a></p>
<p style="margin:48px 0"><a href="#" onclick="setTimeout(() => location.href = '{LINK}?script', 500); return false">By a script</a></p>
<p style="margin:48px 0"><a href="standinmusic:track:1">The app's own scheme</a></p>"""


class Site(BaseHTTPRequestHandler):
    def do_GET(self):
        host = self.headers.get("Host", "").split(":")[0]
        status, kind = 200, "text/html; charset=utf-8"
        if self.path == "/.well-known/assetlinks.json":
            owner = OWNERS.get(host)
            status, kind = (200, "application/json") if owner else (404, "text/plain")
            body = json.dumps([{"relation": ["delegate_permission/common.handle_all_urls"], "target": {"namespace": "android_app", "package_name": owner, "sha256_cert_fingerprints": [fingerprint]}}]) if owner else "none"
        elif self.path.startswith("/page.html"):
            body = PAGE
        else:
            body = f'<!doctype html><meta name=viewport content="width=device-width"><body style="font:20px sans-serif;padding:24px"><p>The web page of<p>{host}{self.path}'
        with open(log, "a") as out:
            out.write(f"{time.time():.1f} {status} {host}{self.path} {self.headers.get('User-Agent', '')[:80]}\n")
        self.send_response(status)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body.encode())))
        self.end_headers()
        self.wfile.write(body.encode())

    do_HEAD = do_GET

    def log_message(self, *_):
        pass


secure = ThreadingHTTPServer(("127.0.0.1", 443), Site)
context = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
context.load_cert_chain(cert, key)
secure.socket = context.wrap_socket(secure.socket, server_side=True, do_handshake_on_connect=False)
threading.Thread(target=secure.serve_forever, daemon=True).start()
ThreadingHTTPServer(("127.0.0.1", 8788), Site).serve_forever()
