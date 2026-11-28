#!/usr/bin/env python3
"""Dev server for Out of Sync: like `python3 -m http.server`, but tells the browser never to cache.

Browsers cache ES modules aggressively, so after a `git pull` the plain server can keep running
old copies of js/*.js and art/assets/*.js. Usage:  python3 serve.py [port]   (default 8765)
"""
import http.server
import os
import sys
import urllib.parse


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def do_GET(self):
        parsed = urllib.parse.urlsplit(self.path)
        if parsed.path == "/":
            target = "/index-3d.html" + (f"?{parsed.query}" if parsed.query else "")
            self.send_response(302)
            self.send_header("Location", target)
            self.end_headers()
            return
        super().do_GET()

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Expires", "0")
        super().end_headers()


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    first = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    for port in range(first, first + 20):
        try:
            server = http.server.ThreadingHTTPServer(("127.0.0.1", port), NoCacheHandler)
            break
        except OSError:
            print(f"Port {port} is busy (another server may already be serving the game there), trying {port + 1}...")
    else:
        sys.exit(f"No free port in {first}-{first + 19}.")
    print(f"Serving on http://127.0.0.1:{port}/index-3d.html (no-cache). Ctrl+C to stop.")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
