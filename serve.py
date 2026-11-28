#!/usr/bin/env python3
"""Dev server for Out of Sync: like `python3 -m http.server`, but tells the browser never to cache.

Browsers cache ES modules aggressively, so after a `git pull` the plain server can keep running
old copies of js/*.js and art/assets/*.js. Usage:  python3 serve.py [port]   (default 8765)
"""
import http.server
import os
import sys


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        self.send_header("Expires", "0")
        super().end_headers()


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    print(f"Serving on http://localhost:{port}/index-3d.html (no-cache)")
    http.server.ThreadingHTTPServer(("127.0.0.1", port), NoCacheHandler).serve_forever()
