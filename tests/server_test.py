#!/usr/bin/env python3
"""Security and functional tests for server.py (stdlib only)."""

from __future__ import annotations

import http.client
import io
import json
import os
from pathlib import Path
import socket
import sys
import tempfile
import threading
import time
import unittest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import server as srv  # noqa: E402


TOKEN = "test-secret-p1-token-123456"
P2_TOKEN = "test-secret-p2-token-654321"


def start_test_server(
    root: Path = ROOT,
    p1_token: str = TOKEN,
    p2_token: str = P2_TOKEN,
    tunnel: srv.TunnelManager | None = None,
) -> tuple[srv.RelayHTTPServer, threading.Thread, int]:
    httpd = srv.RelayHTTPServer(("127.0.0.1", 0), p1_token=p1_token, p2_token=p2_token, root=root, tunnel=tunnel)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, t, port


def stop_test_server(httpd: srv.RelayHTTPServer, thread: threading.Thread) -> None:
    httpd.shutdown_clients()
    httpd.shutdown()
    httpd.server_close()
    thread.join(timeout=2)


def raw_request(port: int, payload: bytes) -> bytes:
    with socket.create_connection(("127.0.0.1", port), timeout=3) as s:
        s.sendall(payload)
        s.shutdown(socket.SHUT_WR)
        chunks = []
        while True:
            data = s.recv(4096)
            if not data:
                break
            chunks.append(data)
        return b"".join(chunks)


class ServerSecurityTests(unittest.TestCase):
    def setUp(self) -> None:
        self.httpd, self.thread, self.port = start_test_server()
        self.cookie_hdr = f"oos_session={TOKEN}"
        self.p2_cookie_hdr = f"oos_session={P2_TOKEN}"

    def tearDown(self) -> None:
        stop_test_server(self.httpd, self.thread)

    def _conn(self) -> http.client.HTTPConnection:
        return http.client.HTTPConnection("127.0.0.1", self.port, timeout=3)

    def _assert_security_headers(self, resp: http.client.HTTPResponse, *, allow_inline_3d: bool = False) -> None:
        self.assertEqual(resp.getheader("Server"), "oos")
        self.assertEqual(resp.getheader("Referrer-Policy"), "no-referrer")
        self.assertEqual(resp.getheader("X-Content-Type-Options"), "nosniff")
        self.assertEqual(resp.getheader("X-Frame-Options"), "DENY")
        self.assertEqual(resp.getheader("Cache-Control"), "no-store")
        csp = resp.getheader("Content-Security-Policy") or ""
        self.assertIn("default-src 'self'", csp)
        self.assertIn("frame-ancestors 'none'", csp)
        self.assertIn("object-src 'none'", csp)
        if allow_inline_3d:
            self.assertIn("https://cdn.jsdelivr.net", csp)
            self.assertIn("'unsafe-inline'", csp)
        else:
            self.assertNotIn("'unsafe-inline'", csp)
            self.assertNotIn("cdn.jsdelivr.net", csp)
            self.assertIn("script-src 'self'", csp)
            self.assertIn("style-src 'self'", csp)

    def test_unauthenticated_fail_closed(self) -> None:
        for method, path in [
            ("GET", "/"),
            ("GET", "/index-3d.html"),
            ("GET", "/cli.html"),
            ("GET", "/js/main.js"),
            ("GET", "/server.py"),
            ("GET", "/api/events?cid=p1"),
            ("GET", "/api/poll?cid=p1"),
            ("POST", "/api/msg"),
        ]:
            conn = self._conn()
            conn.request(method, path)
            resp = conn.getresponse()
            body = resp.read()
            self.assertEqual(resp.status, 403, f"{method} {path} returned {resp.status}")
            self._assert_security_headers(resp)
            self.assertEqual(body, b"Forbidden")
            conn.close()

    def test_entry_key_redirect_and_cookies(self) -> None:
        # Unauthenticated /api/invite also fails closed
        conn = self._conn()
        conn.request("GET", "/api/invite", headers={"X-Requested-With": "oos-relay"})
        r = conn.getresponse()
        r.read()
        self.assertEqual(r.status, 403)
        conn.close()

        # Wrong key fails closed
        conn = self._conn()
        conn.request("GET", "/index-3d.html?key=wrong-token")
        resp = conn.getresponse()
        resp.read()
        self.assertEqual(resp.status, 403)
        self.assertIsNone(resp.getheader("Set-Cookie"))
        conn.close()

        # Valid key on HTTP (no Secure flag): serves 200 HTML directly with Referrer-Policy + SameSite=Strict cookies
        for entry in ("/index-3d.html", "/cli.html"):
            conn = self._conn()
            conn.request("GET", f"{entry}?key={TOKEN}")
            resp = conn.getresponse()
            body = resp.read()
            self.assertEqual(resp.status, 200)
            self.assertIsNone(resp.getheader("Location"))
            self._assert_security_headers(resp, allow_inline_3d=(entry == "/index-3d.html"))
            self.assertGreater(len(body), 0)
            cookies = resp.headers.get_all("Set-Cookie") or []
            self.assertEqual(len(cookies), 2)
            self.assertTrue(any(f"oos_session={TOKEN}; HttpOnly; SameSite=Strict; Path=/" == c for c in cookies))
            self.assertTrue(any("oos_relay=1; SameSite=Strict; Path=/" == c for c in cookies))
            conn.close()

        # Valid key behind HTTPS proxy -> Secure flag appended
        conn = self._conn()
        conn.request("GET", f"/cli.html?key={TOKEN}", headers={"X-Forwarded-Proto": "https"})
        resp = conn.getresponse()
        resp.read()
        self.assertEqual(resp.status, 200)
        self.assertIsNone(resp.getheader("Location"))
        self._assert_security_headers(resp, allow_inline_3d=False)
        cookies = resp.headers.get_all("Set-Cookie") or []
        self.assertTrue(any(c.endswith("; Secure") and "HttpOnly" in c for c in cookies))
        self.assertTrue(all("; Secure" in c for c in cookies))
        conn.close()

        # /favicon.ico returns 204 with security headers and does not burn auth_limiter
        for _ in range(srv.AUTH_RATE_LIMIT + 5):
            conn = self._conn()
            conn.request("GET", "/favicon.ico", headers={"CF-Connecting-IP": "198.51.100.77"})
            resp = conn.getresponse()
            resp.read()
            self.assertEqual(resp.status, 204)
            self._assert_security_headers(resp, allow_inline_3d=False)
            conn.close()
        self.assertEqual(self.httpd.auth_limiter.retry_after("198.51.100.77"), 0)

    def test_authenticated_static_allowlist_and_hardening(self) -> None:
        # Allowed files (including merged origin/main 3D art/anim modules)
        for path, ctype_prefix in [
            ("/index-3d.html", "text/html"),
            ("/cli.html", "text/html"),
            ("/js/main.js", "application/javascript"),
            ("/js/art.js", "application/javascript"),
            ("/js/anim.js", "application/javascript"),
            ("/art/assets/echo.js", "application/javascript"),
            ("/art/materials.js", "application/javascript"),
            ("/css/cli.css", "text/css"),
        ]:
            conn = self._conn()
            conn.request("GET", path, headers={"Cookie": self.cookie_hdr})
            resp = conn.getresponse()
            data = resp.read()
            self.assertEqual(resp.status, 200, path)
            self.assertTrue((resp.getheader("Content-Type") or "").startswith(ctype_prefix))
            self._assert_security_headers(resp, allow_inline_3d=(path == "/index-3d.html"))
            self.assertGreater(len(data), 0)
            conn.close()

        # Rejected paths (traversal, encodings, dotfiles, non-allowlisted extensions)
        rejected = [
            "/",
            "/index.html",
            "/server.py",
            "/serve.py",
            "/README.md",
            "/tests/cli.test.mjs",
            "/art/CONTRACT.md",
            "/art/README.md",
            "/art/requests/echo.txt",
            "/art/watch.mjs",
            "/art/materials.js.bak",
            "/js/",
            "/css/",
            "/.env",
            "/.git/HEAD",
            "/js/.hidden.js",
            "/js/../server.py",
            "/js/%2e%2e/server.py",
            "/js/%252e%252e/server.py",
            "/js/main.js%00.js",
            "/js/main.js%0a",
            "/js\\main.js",
        ]
        for path in rejected:
            raw = f"GET {path} HTTP/1.1\r\nHost: 127.0.0.1\r\nCookie: {self.cookie_hdr}\r\nConnection: close\r\n\r\n".encode("ascii")
            out = raw_request(self.port, raw)
            status_line = out.split(b"\r\n", 1)[0]
            self.assertTrue(b" 404 " in status_line or b" 400 " in status_line, f"{path} -> {status_line!r}")

    def test_symlink_rejection(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "js").mkdir()
            (root / "art").mkdir()
            (root / "js" / "ok.js").write_text("export const ok = 1;\n", encoding="utf-8")
            outside = root.parent / "outside-secret.js"
            outside.write_text("secret", encoding="utf-8")
            try:
                (root / "js" / "link.js").symlink_to(outside)
                outside_dir = Path(tempfile.mkdtemp())
                try:
                    (outside_dir / "x.png").write_bytes(b"PNG")
                    (root / "art" / "linkdir").symlink_to(outside_dir)
                    httpd, thread, port = start_test_server(root=root)
                    try:
                        conn = http.client.HTTPConnection("127.0.0.1", port, timeout=3)
                        conn.request("GET", "/js/ok.js", headers={"Cookie": self.cookie_hdr})
                        self.assertEqual(conn.getresponse().status, 200)
                        conn.close()

                        for bad in ("/js/link.js", "/art/linkdir/x.png"):
                            conn = http.client.HTTPConnection("127.0.0.1", port, timeout=3)
                            conn.request("GET", bad, headers={"Cookie": self.cookie_hdr})
                            r = conn.getresponse()
                            r.read()
                            self.assertEqual(r.status, 404, bad)
                            conn.close()
                    finally:
                        stop_test_server(httpd, thread)
                finally:
                    (outside_dir / "x.png").unlink(missing_ok=True)
                    outside_dir.rmdir()
            finally:
                outside.unlink(missing_ok=True)

    def test_post_msg_csrf_and_validation(self) -> None:
        def post(body: bytes, headers: dict[str, str] | None = None) -> int:
            h = {
                "Cookie": self.cookie_hdr,
                "X-Requested-With": "oos-relay",
                "Content-Type": "application/json",
                "X-Client-Id": "p2-1",
            }
            if headers:
                h.update(headers)
            conn = self._conn()
            conn.request("POST", "/api/msg", body=body, headers=h)
            r = conn.getresponse()
            r.read()
            conn.close()
            return r.status

        valid_hello = json.dumps({"type": "hello"}).encode("utf-8")
        # Missing / bad CSRF headers -> 403
        self.assertEqual(post(valid_hello, {"X-Requested-With": ""}), 403)
        self.assertEqual(post(valid_hello, {"Content-Type": "text/plain"}), 403)
        # Bad X-Client-Id -> 400
        self.assertEqual(post(valid_hello, {"X-Client-Id": "bad cid!"}), 400)
        self.assertEqual(post(valid_hello, {"X-Client-Id": "a" * 33}), 400)
        # Missing Content-Length -> 411; chunked -> 400
        raw_no_cl = (
            f"POST /api/msg HTTP/1.1\r\nHost: 127.0.0.1\r\nCookie: {self.cookie_hdr}\r\n"
            f"X-Requested-With: oos-relay\r\nContent-Type: application/json\r\n"
            f"X-Client-Id: p2-1\r\nConnection: close\r\n\r\n"
        ).encode("ascii")
        self.assertIn(b" 411 ", raw_request(self.port, raw_no_cl).split(b"\r\n", 1)[0])

        raw_chunked = (
            f"POST /api/msg HTTP/1.1\r\nHost: 127.0.0.1\r\nCookie: {self.cookie_hdr}\r\n"
            f"X-Requested-With: oos-relay\r\nContent-Type: application/json\r\n"
            f"X-Client-Id: p2-1\r\nTransfer-Encoding: chunked\r\nConnection: close\r\n\r\n0\r\n\r\n"
        ).encode("ascii")
        self.assertIn(b" 400 ", raw_request(self.port, raw_chunked).split(b"\r\n", 1)[0])

        # Duplicate Content-Length -> 400 (no keep-alive desync)
        raw_dup_cl = (
            f"POST /api/msg HTTP/1.1\r\nHost: 127.0.0.1\r\nCookie: {self.cookie_hdr}\r\n"
            f"X-Requested-With: oos-relay\r\nContent-Type: application/json\r\n"
            f"X-Client-Id: p2-1\r\nContent-Length: 16\r\nContent-Length: 999\r\n"
            f"Connection: close\r\n\r\n{{\"type\":\"hello\"}}"
        ).encode("ascii")
        self.assertIn(b" 400 ", raw_request(self.port, raw_dup_cl).split(b"\r\n", 1)[0])

        # Oversize -> 413
        oversize = json.dumps({"type": "state", "pad": "x" * 4200}).encode("utf-8")
        self.assertEqual(post(oversize), 413)

        # Invalid JSON / NaN / prototype keys / cmd validation -> 400
        for bad_body in [
            b"[]",
            b'{"type":"hello","x":NaN}',
            b'{"type":"unknown"}',
            b'{"type":"hello","__proto__":{"pollute":1}}',
            json.dumps({"type": "cmd", "line": "", "from": "p2"}).encode(),
            json.dumps({"type": "cmd", "line": "x" * 201, "from": "p2"}).encode(),
            json.dumps({"type": "cmd", "line": "freeze\n", "from": "p2"}).encode(),
            json.dumps({"type": "cmd", "line": "freeze", "from": "x" * 33}).encode(),
            json.dumps({"type": "cmd", "line": "freeze"}).encode(),
        ]:
            self.assertEqual(post(bad_body), 400, bad_body)

        # Valid hello and cmd -> 204
        self.assertEqual(post(valid_hello), 204)
        self.assertEqual(post(json.dumps({"type": "cmd", "line": "freeze", "from": "p2-1"}).encode()), 204)

    def test_sse_relay_isolation_max_clients_and_bounded_queue(self) -> None:
        # Invalid cid -> 400
        conn = self._conn()
        conn.request("GET", "/api/events?cid=bad$cid", headers={"Cookie": self.cookie_hdr})
        r = conn.getresponse()
        r.read()
        self.assertEqual(r.status, 400)
        conn.close()

        # Open p1 and p2 SSE connections
        c1 = self._conn()
        c1.request("GET", "/api/events?cid=p1", headers={"Cookie": self.cookie_hdr})
        r1 = c1.getresponse()
        self.assertEqual(r1.status, 200)
        self.assertEqual(r1.getheader("X-Accel-Buffering"), "no")
        self.assertTrue((r1.getheader("Content-Type") or "").startswith("text/event-stream"))
        self.assertEqual(r1.fp.readline(), b": ok\n")
        self.assertEqual(r1.fp.readline(), b"\n")

        c2 = self._conn()
        c2.request("GET", "/api/events?cid=p2", headers={"Cookie": self.cookie_hdr})
        r2 = c2.getresponse()
        self.assertEqual(r2.status, 200)
        self.assertEqual(r2.fp.readline(), b": ok\n")
        self.assertEqual(r2.fp.readline(), b"\n")

        # p2 sends cmd -> p1 receives it, p2 does NOT
        post_conn = self._conn()
        payload = json.dumps({"type": "cmd", "line": "temporal 3", "from": "p2"}).encode("utf-8")
        post_conn.request(
            "POST",
            "/api/msg",
            body=payload,
            headers={
                "Cookie": self.cookie_hdr,
                "X-Requested-With": "oos-relay",
                "Content-Type": "application/json",
                "X-Client-Id": "p2",
            },
        )
        pr = post_conn.getresponse()
        pr.read()
        self.assertEqual(pr.status, 204)
        post_conn.close()

        line = r1.fp.readline()
        self.assertTrue(line.startswith(b"data: "))
        self.assertEqual(r1.fp.readline(), b"\n")
        self.assertEqual(json.loads(line[6:].decode("utf-8"))["line"], "temporal 3")

        # Verify p2 did not get self-echo
        r2.fp.raw._sock.settimeout(0.15)
        with self.assertRaises((TimeoutError, socket.timeout)):
            r2.fp.readline()

        c1.close()
        c2.close()

    def test_sse_max_clients_and_queue_overflow(self) -> None:
        # Use fresh server to avoid msg rate limit interfering with 70-msg queue overflow test
        self.httpd.msg_limiter = srv.SlidingRateLimiter(500, 1.0)
        conns = []
        resps = []
        for i in range(srv.MAX_CLIENTS):
            c = self._conn()
            c.request("GET", f"/api/events?cid=c{i}", headers={"Cookie": self.cookie_hdr})
            r = c.getresponse()
            self.assertEqual(r.status, 200)
            r.fp.readline()
            r.fp.readline()
            conns.append(c)
            resps.append(r)

        # 9th client -> 503
        c_extra = self._conn()
        c_extra.request("GET", "/api/events?cid=c99", headers={"Cookie": self.cookie_hdr})
        r_extra = c_extra.getresponse()
        r_extra.read()
        self.assertEqual(r_extra.status, 503)
        c_extra.close()

        # Close one client -> finally cleans up slot -> new client succeeds (200)
        resps.pop().close()
        conns.pop().close()
        for _ in range(30):
            with self.httpd.clients_lock:
                if len(self.httpd.clients) < srv.MAX_CLIENTS:
                    break
            threading.Event().wait(0.05)

        c_new = self._conn()
        c_new.request("GET", "/api/events?cid=c_new", headers={"Cookie": self.cookie_hdr})
        r_new = c_new.getresponse()
        self.assertEqual(r_new.status, 200)
        r_new.fp.readline()
        r_new.fp.readline()
        resps.append(r_new)
        conns.append(c_new)

        # Bounded queue (maxsize=64): slow/blocked consumer drops oldest, never unbounded RAM
        import queue as _q

        slow_q: _q.Queue[bytes | None] = _q.Queue(maxsize=srv.SSE_QUEUE_SIZE)
        with self.httpd.clients_lock:
            cid_slot = next(self.httpd.conn_ids)
            self.httpd.clients[cid_slot] = ("slow", slow_q)
        try:
            for i in range(70):
                self.httpd.broadcast("other", f"data: {{\"seq\":{i}}}\n\n".encode("utf-8"))
            seqs = []
            while not slow_q.empty():
                item = slow_q.get_nowait()
                if item:
                    seqs.append(json.loads(item[6:].decode("utf-8"))["seq"])
            self.assertEqual(len(seqs), srv.SSE_QUEUE_SIZE)
            self.assertEqual(seqs[0], 70 - srv.SSE_QUEUE_SIZE)
            self.assertEqual(seqs[-1], 69)
        finally:
            with self.httpd.clients_lock:
                self.httpd.clients.pop(cid_slot, None)

        for r in resps:
            r.close()
        for c in conns:
            c.close()

    def test_rate_limits(self) -> None:
        # Failed auth rate limit per source (20 per 60s -> 21st is 429 with Retry-After)
        attacker_hdr = {"CF-Connecting-IP": "198.51.100.10"}
        for _ in range(srv.AUTH_RATE_LIMIT):
            c = self._conn()
            c.request("GET", "/index-3d.html?key=bad", headers=attacker_hdr)
            r = c.getresponse()
            r.read()
            self.assertEqual(r.status, 403)
            c.close()

        c = self._conn()
        c.request("GET", "/index-3d.html?key=bad", headers=attacker_hdr)
        r = c.getresponse()
        r.read()
        self.assertEqual(r.status, 429)
        self.assertIsNotNone(r.getheader("Retry-After"))
        c.close()

        # Authenticated session is NEVER locked out even when same source IP is rate-limited
        c = self._conn()
        c.request("GET", "/js/main.js", headers={"Cookie": self.cookie_hdr, **attacker_hdr})
        r = c.getresponse()
        r.read()
        self.assertEqual(r.status, 200)
        c.close()

        # Proxied/remote source locked out by failed auth STILL gets 429 even with valid ?key=
        c = self._conn()
        c.request("GET", f"/cli.html?key={P2_TOKEN}", headers=attacker_hdr)
        r = c.getresponse()
        r.read()
        self.assertEqual(r.status, 429)
        c.close()

        # Direct loopback stale-cookie flood does NOT lock out valid local ?key= entry (clears stale lockout)
        for _ in range(srv.AUTH_RATE_LIMIT + 5):
            c = self._conn()
            c.request(
                "POST",
                "/api/msg",
                body=b'{"type":"hello"}',
                headers={
                    "Cookie": "oos_session=stale-old-token",
                    "X-Requested-With": "oos-relay",
                    "Content-Type": "application/json",
                    "X-Client-Id": "stale",
                },
            )
            r = c.getresponse()
            r.read()
            c.close()

        c = self._conn()
        c.request("GET", f"/index-3d.html?key={TOKEN}")
        r = c.getresponse()
        r.read()
        self.assertEqual(r.status, 200)
        fresh_cookie = [ck.split(";", 1)[0] for ck in (r.headers.get_all("Set-Cookie") or [])]
        c.close()

        c = self._conn()
        c.request("GET", "/index-3d.html", headers={"Cookie": "; ".join(fresh_cookie)})
        r = c.getresponse()
        r.read()
        self.assertEqual(r.status, 200)
        c.close()

        # Another client IP can still authenticate cleanly
        c = self._conn()
        c.request("GET", f"/cli.html?key={P2_TOKEN}", headers={"CF-Connecting-IP": "203.0.113.20"})
        r = c.getresponse()
        r.read()
        self.assertEqual(r.status, 200)
        c.close()

        # Msg rate limit (40 per 1s -> 41st is 429)
        self.httpd.auth_limiter = srv.SlidingRateLimiter(20, 60.0)
        body = json.dumps({"type": "hello"}).encode("utf-8")
        headers = {
            "Cookie": self.cookie_hdr,
            "X-Requested-With": "oos-relay",
            "Content-Type": "application/json",
            "X-Client-Id": "p1",
        }
        for _ in range(srv.MSG_RATE_LIMIT):
            c = self._conn()
            c.request("POST", "/api/msg", body=body, headers=headers)
            r = c.getresponse()
            r.read()
            self.assertEqual(r.status, 204)
            c.close()

        c = self._conn()
        c.request("POST", "/api/msg", body=body, headers=headers)
        r = c.getresponse()
        r.read()
        self.assertEqual(r.status, 429)
        self.assertIsNotNone(r.getheader("Retry-After"))
        c.close()

    def test_log_sanitization(self) -> None:
        buf = io.StringIO()
        old_err = sys.stderr
        sys.stderr = buf
        try:
            c = self._conn()
            c.request("GET", f"/index-3d.html?key={TOKEN}")
            c.getresponse().read()
            c.close()
        finally:
            sys.stderr = old_err
        logged = buf.getvalue()
        self.assertNotIn(TOKEN, logged)
        self.assertNotIn(P2_TOKEN, logged)
        self.assertNotIn("?key=", logged)

    def test_role_separation_and_p2_least_privilege(self) -> None:
        # P2 token rejected on P1's index-3d.html
        c = self._conn()
        c.request("GET", f"/index-3d.html?key={P2_TOKEN}")
        r = c.getresponse()
        r.read()
        self.assertEqual(r.status, 403)
        self.assertIsNone(r.getheader("Set-Cookie"))
        c.close()

        # P2 token accepted on cli.html (200 direct) and sets P2 session cookie
        c = self._conn()
        c.request("GET", f"/cli.html?key={P2_TOKEN}")
        r = c.getresponse()
        r.read()
        self.assertEqual(r.status, 200)
        cookies = r.headers.get_all("Set-Cookie") or []
        self.assertTrue(any(f"oos_session={P2_TOKEN}; HttpOnly; SameSite=Strict; Path=/" == ck for ck in cookies))
        c.close()

        # P2 static allowlist: allowed paths succeed
        for ok_path in ("/cli.html", "/css/cli.css", "/js/cli/bus.js"):
            c = self._conn()
            c.request("GET", ok_path, headers={"Cookie": self.p2_cookie_hdr})
            r = c.getresponse()
            r.read()
            self.assertEqual(r.status, 200, ok_path)
            self._assert_security_headers(r, allow_inline_3d=False)
            c.close()

        # P2 static least privilege: non-P2 paths return 403
        for blocked_path in (
            "/index-3d.html",
            "/js/main.js",
            "/js/art.js",
            "/js/features/cli.js",
            "/art/assets/echo.js",
            "/art/materials.js",
            "/art/requests/echo.txt",
            "/css/style3d.css",
            "/js/cli/../main.js",
            "/js/cli/%2e%2e/main.js",
            "/server.py",
            "/serve.py",
            "/api/invite",
        ):
            c = self._conn()
            c.request("GET", blocked_path, headers={"Cookie": self.p2_cookie_hdr, "X-Requested-With": "oos-relay"})
            r = c.getresponse()
            r.read()
            self.assertEqual(r.status, 403, blocked_path)
            c.close()

        # P2 relay message types: hello/cmd allowed (204), state/result forbidden (403)
        def post_as(cookie: str, payload: dict) -> int:
            conn = self._conn()
            conn.request(
                "POST",
                "/api/msg",
                body=json.dumps(payload).encode("utf-8"),
                headers={
                    "Cookie": cookie,
                    "X-Requested-With": "oos-relay",
                    "Content-Type": "application/json",
                    "X-Client-Id": "peer-1",
                },
            )
            resp = conn.getresponse()
            resp.read()
            conn.close()
            return resp.status

        self.assertEqual(post_as(self.p2_cookie_hdr, {"type": "hello"}), 204)
        self.assertEqual(post_as(self.p2_cookie_hdr, {"type": "cmd", "line": "freeze", "from": "p2"}), 204)
        self.assertEqual(post_as(self.p2_cookie_hdr, {"type": "state", "state": {}}), 403)
        self.assertEqual(post_as(self.p2_cookie_hdr, {"type": "result", "ok": True}), 403)
        # P1 can send state and result
        self.assertEqual(post_as(self.cookie_hdr, {"type": "state", "state": {}}), 204)
        self.assertEqual(post_as(self.cookie_hdr, {"type": "result", "ok": True}), 204)

    def test_invite_endpoint_security(self) -> None:
        # Missing X-Requested-With -> 403
        c = self._conn()
        c.request("GET", "/api/invite", headers={"Cookie": self.cookie_hdr})
        r = c.getresponse()
        r.read()
        self.assertEqual(r.status, 403)
        c.close()

        # P2 role -> 403 even with CSRF header
        c = self._conn()
        c.request("GET", "/api/invite", headers={"Cookie": self.p2_cookie_hdr, "X-Requested-With": "oos-relay"})
        r = c.getresponse()
        r.read()
        self.assertEqual(r.status, 403)
        c.close()

        # Any proxy header -> 403
        for hdr in srv.PROXY_HEADERS:
            c = self._conn()
            c.request(
                "GET",
                "/api/invite",
                headers={"Cookie": self.cookie_hdr, "X-Requested-With": "oos-relay", hdr: "1.2.3.4"},
            )
            r = c.getresponse()
            r.read()
            self.assertEqual(r.status, 403, f"Proxy header {hdr} should be rejected")
            c.close()

        # Non-loopback client_address -> 403
        sent: list[tuple[int, str]] = []
        handler = srv.RelayHandler.__new__(srv.RelayHandler)
        handler.client_address = ("198.51.100.5", 12345)
        handler.headers = http.client.HTTPMessage()
        handler.headers["X-Requested-With"] = "oos-relay"
        handler._send_text = lambda code, body, *a, **kw: sent.append((code, body))  # type: ignore[method-assign]
        handler._handle_invite("p1")
        self.assertEqual(sent, [(403, "Forbidden")])

        # Real server with mock tunnel -> 200 JSON with strict CSP and actual port
        with tempfile.TemporaryDirectory() as tmp:
            mock_bin = Path(tmp) / "mock_cloudflared.py"
            mock_bin.write_text(
                f"#!{sys.executable}\n"
                "import time\n"
                "print('https://evil.example.com', flush=True)\n"
                "print('http://insecure.trycloudflare.com', flush=True)\n"
                "print('https://fake.trycloudflare.com.evil.com', flush=True)\n"
                "print('|  https://valid-game-42.trycloudflare.com  |', flush=True)\n"
                "time.sleep(10)\n",
                encoding="utf-8",
            )
            os.chmod(mock_bin, 0o755)
            tm = srv.TunnelManager(0, p2_token=P2_TOKEN, binary=str(mock_bin))
            httpd, thread, port = start_test_server(tunnel=tm)
            tm.port = port
            tm.start()
            try:
                deadline = time.monotonic() + 3.0
                data = {}
                while time.monotonic() < deadline:
                    c = http.client.HTTPConnection("127.0.0.1", port, timeout=3)
                    c.request("GET", "/api/invite", headers={"Cookie": self.cookie_hdr, "X-Requested-With": "oos-relay"})
                    r = c.getresponse()
                    raw = r.read()
                    self.assertEqual(r.status, 200)
                    self._assert_security_headers(r, allow_inline_3d=False)
                    data = json.loads(raw.decode("utf-8"))
                    c.close()
                    if data["status"] == "ready":
                        break
                    time.sleep(0.05)
                self.assertEqual(data["status"], "ready")
                self.assertEqual(data["localUrl"], f"http://127.0.0.1:{port}/cli.html?key={P2_TOKEN}")
                self.assertEqual(
                    data["tunnelUrl"],
                    f"https://valid-game-42.trycloudflare.com/cli.html?key={P2_TOKEN}",
                )
            finally:
                tm.stop()
                stop_test_server(httpd, thread)

    def test_tunnel_manager(self) -> None:
        # Missing binary -> unavailable
        tm_missing = srv.TunnelManager(8765, p2_token=P2_TOKEN, binary="definitely-missing-cloudflared-bin-xyz")
        tm_missing.start()
        self.assertEqual(tm_missing.snapshot(), ("unavailable", None))
        tm_missing.stop()

        # Disabled -> disabled
        tm_disabled = srv.TunnelManager(8765, p2_token=P2_TOKEN, enabled=False)
        tm_disabled.start()
        self.assertEqual(tm_disabled.snapshot(), ("disabled", None))
        tm_disabled.stop()

        with tempfile.TemporaryDirectory() as tmp:
            # Spoofed/evil URLs ignored; valid URL -> ready; stop() terminates child
            mock_ok = Path(tmp) / "mock_ok.py"
            mock_ok.write_text(
                f"#!{sys.executable}\n"
                "import time\n"
                "print('https://evil.com/x', flush=True)\n"
                "print('https://api.trycloudflare.com/tunnel', flush=True)\n"
                "print('https://-bad.trycloudflare.com', flush=True)\n"
                "print('https://sub.trycloudflare.com.attacker.org', flush=True)\n"
                "print('https://alpha-01.trycloudflare.com/', flush=True)\n"
                "time.sleep(30)\n",
                encoding="utf-8",
            )
            os.chmod(mock_ok, 0o755)
            tm_ok = srv.TunnelManager(8765, p2_token=P2_TOKEN, binary=str(mock_ok))
            tm_ok.start()
            proc = tm_ok._proc
            self.assertIsNotNone(proc)
            try:
                deadline = time.monotonic() + 3.0
                while time.monotonic() < deadline and tm_ok.snapshot()[0] == "starting":
                    time.sleep(0.03)
                self.assertEqual(tm_ok.snapshot(), ("ready", "https://alpha-01.trycloudflare.com"))
            finally:
                tm_ok.stop()
            assert proc is not None
            self.assertIsNotNone(proc.poll())

            # Process exits before URL -> error
            mock_fail = Path(tmp) / "mock_fail.py"
            mock_fail.write_text(
                f"#!{sys.executable}\n"
                "import sys\n"
                "print('fatal error: network down', flush=True)\n"
                "sys.exit(1)\n",
                encoding="utf-8",
            )
            os.chmod(mock_fail, 0o755)
            tm_fail = srv.TunnelManager(8765, p2_token=P2_TOKEN, binary=str(mock_fail))
            tm_fail.start()
            deadline = time.monotonic() + 3.0
            while time.monotonic() < deadline and tm_fail.snapshot()[0] == "starting":
                time.sleep(0.03)
            self.assertEqual(tm_fail.snapshot(), ("error", None))
            tm_fail.stop()

    def test_poll_relay_csrf_delivery_and_limits(self) -> None:
        # Missing X-Requested-With -> 403
        c = self._conn()
        c.request("GET", "/api/poll?cid=p1", headers={"Cookie": self.cookie_hdr})
        r = c.getresponse()
        r.read()
        self.assertEqual(r.status, 403)
        c.close()

        # Invalid cid -> 400
        c = self._conn()
        c.request("GET", "/api/poll?cid=bad$cid", headers={"Cookie": self.cookie_hdr, "X-Requested-With": "oos-relay"})
        r = c.getresponse()
        r.read()
        self.assertEqual(r.status, 400)
        c.close()

        # Register p1 and p2 poll clients via an initial quick timeout or concurrent long-poll
        results: dict[str, tuple[int, dict, list[tuple[str, str]], bytes]] = {}

        def do_poll(name: str, cid: str, cookie: str) -> None:
            conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
            conn.request("GET", f"/api/poll?cid={cid}", headers={"Cookie": cookie, "X-Requested-With": "oos-relay"})
            resp = conn.getresponse()
            raw = resp.read()
            headers = list(resp.getheaders())
            data = json.loads(raw.decode("utf-8")) if resp.status == 200 else {}
            results[name] = (resp.status, data, headers, raw)
            conn.close()

        # 1. Start p1 long-polling in background thread
        t_p1 = threading.Thread(target=do_poll, args=("p1", "p1-cid", self.cookie_hdr), daemon=True)
        t_p1.start()

        # Wait until p1-cid is registered as in-flight
        deadline = time.monotonic() + 2.0
        while time.monotonic() < deadline:
            with self.httpd.clients_lock:
                if "p1-cid" in self.httpd.poll_clients:
                    break
            time.sleep(0.02)

        # Start p2 long-polling too
        t_p2 = threading.Thread(target=do_poll, args=("p2", "p2-cid", self.p2_cookie_hdr), daemon=True)
        t_p2.start()
        deadline = time.monotonic() + 2.0
        while time.monotonic() < deadline:
            with self.httpd.clients_lock:
                if "p2-cid" in self.httpd.poll_clients:
                    break
            time.sleep(0.02)

        # 2. P2 posts a cmd -> P1 receives it via /api/poll, P2 does NOT get self-echo
        c = self._conn()
        c.request(
            "POST",
            "/api/msg",
            body=json.dumps({"type": "cmd", "line": "temporal 3", "from": "p2"}).encode("utf-8"),
            headers={
                "Cookie": self.p2_cookie_hdr,
                "X-Requested-With": "oos-relay",
                "Content-Type": "application/json",
                "X-Client-Id": "p2-cid",
            },
        )
        pr = c.getresponse()
        pr.read()
        self.assertEqual(pr.status, 204)
        c.close()

        t_p1.join(timeout=2.0)
        self.assertIn("p1", results)
        st1, d1, h1, raw1 = results["p1"]
        self.assertEqual(st1, 200)
        self.assertEqual(dict((k.lower(), v) for k, v in h1).get("content-length"), str(len(raw1)))
        self.assertEqual(d1["messages"], [{"type": "cmd", "line": "temporal 3", "from": "p2"}])

        # 3. P1 posts a state -> P2 receives it immediately; queued msg between polls also delivered on P2's next poll
        c = self._conn()
        c.request(
            "POST",
            "/api/msg",
            body=json.dumps({"type": "state", "state": {"mode": "temporal", "levelIdx": 1}}).encode("utf-8"),
            headers={
                "Cookie": self.cookie_hdr,
                "X-Requested-With": "oos-relay",
                "Content-Type": "application/json",
                "X-Client-Id": "p1-cid",
            },
        )
        pr = c.getresponse()
        pr.read()
        self.assertEqual(pr.status, 204)
        c.close()

        t_p2.join(timeout=2.0)
        self.assertIn("p2", results)
        st2, d2, h2, raw2 = results["p2"]
        self.assertEqual(st2, 200)
        self.assertEqual(dict((k.lower(), v) for k, v in h2).get("content-length"), str(len(raw2)))
        self.assertEqual(d2["messages"], [{"type": "state", "state": {"mode": "temporal", "levelIdx": 1}}])

        # Message posted while p2-cid is idle (between polls) is buffered and returned immediately on next poll
        c = self._conn()
        c.request(
            "POST",
            "/api/msg",
            body=json.dumps({"type": "result", "ok": True, "text": "queued"}).encode("utf-8"),
            headers={
                "Cookie": self.cookie_hdr,
                "X-Requested-With": "oos-relay",
                "Content-Type": "application/json",
                "X-Client-Id": "p1-cid",
            },
        )
        self.assertEqual(c.getresponse().status, 204)
        c.close()

        do_poll("p2_next", "p2-cid", self.p2_cookie_hdr)
        st2b, d2b, _, _ = results["p2_next"]
        self.assertEqual(st2b, 200)
        self.assertEqual(d2b["messages"], [{"type": "result", "ok": True, "text": "queued"}])

        # 4. Active MAX_CLIENTS cap (8 active SSE clients -> 9th poll returns 503)
        # First clear idle poll_clients, or test idle eviction vs active cap
        sse_conns = []
        sse_resps = []
        for i in range(srv.MAX_CLIENTS):
            sc = self._conn()
            sc.request("GET", f"/api/events?cid=s{i}", headers={"Cookie": self.cookie_hdr})
            sr = sc.getresponse()
            self.assertEqual(sr.status, 200)
            sr.fp.readline()
            sr.fp.readline()
            sse_conns.append(sc)
            sse_resps.append(sr)

        # With 8 active SSE clients (and idle p1-cid, p2-cid evicted), a new cid still gets 503
        c = self._conn()
        c.request("GET", "/api/poll?cid=overflow", headers={"Cookie": self.cookie_hdr, "X-Requested-With": "oos-relay"})
        r = c.getresponse()
        r.read()
        self.assertEqual(r.status, 503)
        c.close()

        for sr in sse_resps:
            sr.close()
        for sc in sse_conns:
            sc.close()


if __name__ == "__main__":
    unittest.main(verbosity=2)
