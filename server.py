#!/usr/bin/env python3
"""Local HTTP + SSE relay server for De-sync Re-sync (P1 <-> P2)."""

from __future__ import annotations

import argparse
import atexit
from collections import OrderedDict, deque
import hmac
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import itertools
import json
import math
import os
from pathlib import Path
import queue
import re
import secrets
import select
import shutil
import signal
import socket
import subprocess
import threading
import time
from urllib.parse import parse_qs, unquote
import webbrowser

ROOT = Path(__file__).resolve().parent

MAX_CLIENTS = 8
SSE_QUEUE_SIZE = 64
SSE_PING_INTERVAL = 15.0
REQUEST_TIMEOUT = 10.0
POLL_TIMEOUT = 20.0
POLL_CLIENT_TTL = 35.0
TUNNEL_REG_WAIT = 5.0
TUNNEL_DNS_GRACE = 2.0
_POLL_SUPERSEDED = object()
MAX_MSG_BYTES = 4096
MAX_CMD_LINE = 200
MAX_FROM_LEN = 32
MAX_JSON_DEPTH = 8

AUTH_RATE_LIMIT = 20
AUTH_RATE_WINDOW = 60.0
MSG_RATE_LIMIT = 40
MSG_RATE_WINDOW = 1.0

CID_RE = re.compile(r"[a-zA-Z0-9_-]{1,32}")
INT_RE = re.compile(r"[0-9]+")
CTRL_RE = re.compile(r"[\x00-\x1f\x7f]")
TUNNEL_ORIGIN_RE = re.compile(
    r"https://[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.trycloudflare\.com(?=$|[\s/])"
)

ALLOWED_EXACT = {"/index-3d.html", "/cli.html"}
ALLOWED_PREFIX_PARTS = {"js", "css", "art", "media"}
ALLOWED_TYPES = {"hello", "cmd", "result", "state"}
P2_ALLOWED_TYPES = {"hello", "cmd"}
P2_EXACT_STATIC = {"/cli.html", "/css/cli.css"}
PROXY_HEADERS = (
    "CF-Connecting-IP",
    "CF-Ray",
    "X-Forwarded-For",
    "X-Forwarded-Proto",
    "X-Forwarded-Host",
    "Forwarded",
    "Via",
)
LOOPBACK_HOSTS = {"127.0.0.1", "localhost", "::1"}
FORBIDDEN_KEYS = {"__proto__", "constructor", "prototype"}

MIME_TYPES = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml",
    ".glb": "model/gltf-binary",
    ".gltf": "model/gltf+json",
    ".woff2": "font/woff2",
    ".wav": "audio/wav",
    ".mp3": "audio/mpeg",
    ".ogg": "audio/ogg",
}

CSP_STRICT = (
    "default-src 'self'; "
    "script-src 'self'; "
    "style-src 'self'; "
    "connect-src 'self'; "
    "img-src 'self' data:; "
    "object-src 'none'; "
    "base-uri 'none'; "
    "frame-ancestors 'none'"
)

# index-3d.html requires importmap, Three.js CDN, and js/features/* dynamic <style> tags.
CSP_INDEX_3D = (
    "default-src 'self'; "
    "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
    "style-src 'self' 'unsafe-inline'; "
    "connect-src 'self'; "
    "img-src 'self' data:; "
    "object-src 'none'; "
    "base-uri 'none'; "
    "frame-ancestors 'none'"
)


class SlidingRateLimiter:
    """Thread-safe per-key sliding-window rate limiter with bounded key map."""

    def __init__(self, limit: int, window: float, max_keys: int = 1024) -> None:
        self.limit = limit
        self.window = window
        self.max_keys = max_keys
        self._buckets: OrderedDict[str, deque[float]] = OrderedDict()
        self._lock = threading.Lock()

    def _bucket(self, key: str, now: float, create: bool) -> deque[float] | None:
        q = self._buckets.get(key)
        if q is None:
            if not create:
                return None
            if len(self._buckets) >= self.max_keys:
                self._buckets.popitem(last=False)
            q = deque()
            self._buckets[key] = q
        else:
            self._buckets.move_to_end(key)
        cutoff = now - self.window
        while q and q[0] <= cutoff:
            q.popleft()
        return q

    def retry_after(self, key: str = "") -> int:
        now = time.monotonic()
        with self._lock:
            q = self._bucket(key, now, create=False)
            if not q or len(q) < self.limit:
                return 0
            return max(1, math.ceil(q[0] + self.window - now))

    def hit(self, key: str = "") -> int:
        """Record an event; return 0 if allowed, else Retry-After seconds."""
        now = time.monotonic()
        with self._lock:
            q = self._bucket(key, now, create=True)
            assert q is not None
            if len(q) >= self.limit:
                return max(1, math.ceil(q[0] + self.window - now))
            q.append(now)
            return 0

    def clear(self, key: str = "") -> None:
        with self._lock:
            self._buckets.pop(key, None)


def _sanitize_log(value: object) -> str:
    return CTRL_RE.sub("?", str(value))[:160]


def _get_cookie(header: str, name: str) -> str | None:
    if not header:
        return None
    for part in header.split(";"):
        if "=" not in part:
            continue
        k, v = part.split("=", 1)
        if k.strip() == name:
            return v.strip()
    return None


def resolve_static_path(raw_path: str, root: Path = ROOT) -> Path | None:
    """Validate and resolve a static asset path under root without following symlinks."""
    if not raw_path.startswith("/"):
        return None
    if "%00" in raw_path.lower() or "\x00" in raw_path or "\\" in raw_path or ".." in raw_path:
        return None
    if CTRL_RE.search(raw_path):
        return None

    # Unquote once to prevent double-encoding bypasses.
    unquoted = unquote(raw_path)
    if not unquoted.startswith("/") or unquoted.endswith("/"):
        return None
    if ".." in unquoted or "\\" in unquoted or "\x00" in unquoted or CTRL_RE.search(unquoted):
        return None

    parts = unquoted[1:].split("/")
    if not parts or any(not p or p in (".", "..") or p.startswith(".") for p in parts):
        return None

    in_exact = unquoted in ALLOWED_EXACT
    in_prefix = len(parts) >= 2 and parts[0] in ALLOWED_PREFIX_PARTS
    if not (in_exact or in_prefix):
        return None

    suffix = Path(parts[-1]).suffix.lower()
    if suffix not in MIME_TYPES:
        return None

    cur = root
    for part in parts:
        cur = cur / part
        if cur.is_symlink():
            return None

    try:
        resolved = cur.resolve()
        resolved.relative_to(root)
    except (OSError, ValueError):
        return None

    if not resolved.is_file():
        return None
    return resolved


def is_p2_allowed_path(raw_path: str) -> bool:
    """Restrict P2 guests to /cli.html, /css/cli.css, and /js/cli/*.js only."""
    if not raw_path.startswith("/") or "%00" in raw_path.lower():
        return False
    if "\x00" in raw_path or "\\" in raw_path or ".." in raw_path or CTRL_RE.search(raw_path):
        return False
    unquoted = unquote(raw_path)
    if not unquoted.startswith("/") or unquoted.endswith("/"):
        return False
    if ".." in unquoted or "\\" in unquoted or "\x00" in unquoted or CTRL_RE.search(unquoted):
        return False
    parts = unquoted[1:].split("/")
    if not parts or any(not p or p in (".", "..") or p.startswith(".") for p in parts):
        return False
    if unquoted in P2_EXACT_STATIC:
        return True
    return len(parts) == 3 and parts[0] == "js" and parts[1] == "cli" and Path(parts[2]).suffix.lower() == ".js"


class TunnelManager:
    """Lifecycle manager for an optional cloudflared quick tunnel."""

    def __init__(
        self,
        port: int,
        p2_token: str = "",
        binary: str | None = None,
        enabled: bool = True,
    ) -> None:
        self.port = port
        self.p2_token = p2_token
        self._binary_arg = binary
        self.enabled = enabled
        self._lock = threading.Lock()
        self._status = "disabled" if not enabled else "starting"
        self._tunnel_origin: str | None = None
        self._proc: subprocess.Popen[str] | None = None
        self._reader: threading.Thread | None = None
        self._stopping = False
        self._stop_event = threading.Event()

    def snapshot(self) -> tuple[str, str | None]:
        with self._lock:
            return self._status, self._tunnel_origin

    def start(self) -> None:
        if not self.enabled:
            with self._lock:
                self._status = "disabled"
            return

        bin_name = "cloudflared" if self._binary_arg is None else self._binary_arg
        bin_path = shutil.which(bin_name) if bin_name else None
        if not bin_path:
            with self._lock:
                self._status = "unavailable"
            return

        cmd = [
            bin_path,
            "tunnel",
            "--no-autoupdate",
            "--url",
            f"http://127.0.0.1:{self.port}",
        ]
        try:
            proc = subprocess.Popen(
                cmd,
                shell=False,
                stdin=subprocess.DEVNULL,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                errors="replace",
                bufsize=1,
            )
        except OSError:
            with self._lock:
                self._status = "error"
            return

        with self._lock:
            self._proc = proc
            self._status = "starting"
        self._reader = threading.Thread(target=self._read_output, args=(proc,), daemon=True)
        self._reader.start()

    def _publish_origin(self, origin: str) -> None:
        with self._lock:
            if self._stopping or self._tunnel_origin is not None:
                return
            self._tunnel_origin = origin
            self._status = "ready"
        if self.p2_token:
            print(f"  P2 Tunnel URL: {origin}/cli.html?key={self.p2_token}", flush=True)

    def _read_output(self, proc: subprocess.Popen[str]) -> None:
        assert proc.stdout is not None
        pending_origin: str | None = None
        url_seen_at = 0.0
        try:
            while not self._stopping:
                line = proc.stdout.readline(4096)
                if not line:
                    break
                if self._tunnel_origin is None and pending_origin is None:
                    m = TUNNEL_ORIGIN_RE.search(line)
                    if m and (m.start() == 0 or line[m.start() - 1].isspace() or line[m.start() - 1] in "|\"'("):
                        origin = m.group(0)
                        if origin != "https://api.trycloudflare.com":
                            if self._binary_arg is not None:
                                self._publish_origin(origin)
                            else:
                                pending_origin = origin
                                url_seen_at = time.monotonic()
                if pending_origin is not None and self._tunnel_origin is None:
                    registered = "Registered tunnel connection" in line
                    if registered or (time.monotonic() - url_seen_at >= TUNNEL_REG_WAIT):
                        self._stop_event.wait(TUNNEL_DNS_GRACE)
                        if not self._stopping:
                            self._publish_origin(pending_origin)
        except (OSError, ValueError):
            pass
        finally:
            if pending_origin is not None and self._tunnel_origin is None and not self._stopping:
                self._stop_event.wait(TUNNEL_DNS_GRACE)
                if not self._stopping:
                    self._publish_origin(pending_origin)
            rc = proc.poll()
            if rc is None:
                try:
                    proc.wait(timeout=0.5)
                except subprocess.TimeoutExpired:
                    pass
            with self._lock:
                if not self._stopping and self._tunnel_origin is None and self._status == "starting":
                    self._status = "error"

    def stop(self) -> None:
        with self._lock:
            self._stopping = True
            self._stop_event.set()
            proc = self._proc
            self._proc = None
        if proc is None:
            return
        if proc.poll() is None:
            try:
                proc.terminate()
                proc.wait(timeout=3.0)
            except subprocess.TimeoutExpired:
                proc.kill()
                try:
                    proc.wait(timeout=2.0)
                except subprocess.TimeoutExpired:
                    pass
            except OSError:
                pass
        if proc.stdout is not None:
            try:
                proc.stdout.close()
            except OSError:
                pass
        if self._reader is not None and self._reader is not threading.current_thread():
            self._reader.join(timeout=1.0)


def _check_json_safety(obj: object, depth: int = 0) -> bool:
    if depth > MAX_JSON_DEPTH:
        return False
    if isinstance(obj, dict):
        for k, v in obj.items():
            if not isinstance(k, str) or k in FORBIDDEN_KEYS:
                return False
            if not _check_json_safety(v, depth + 1):
                return False
    elif isinstance(obj, list):
        for item in obj:
            if not _check_json_safety(item, depth + 1):
                return False
    return True


def _reject_json_constant(val: str) -> None:
    raise ValueError(f"Non-standard JSON constant: {val}")


def validate_relay_message(raw_body: bytes) -> dict | None:
    """Parse and validate a relay message JSON object."""
    try:
        text = raw_body.decode("utf-8")
        data = json.loads(text, parse_constant=_reject_json_constant)
    except (UnicodeDecodeError, json.JSONDecodeError, ValueError):
        return None

    if not isinstance(data, dict) or not _check_json_safety(data):
        return None

    msg_type = data.get("type")
    if not isinstance(msg_type, str) or msg_type not in ALLOWED_TYPES:
        return None

    if msg_type == "cmd":
        line = data.get("line")
        frm = data.get("from")
        if not isinstance(line, str) or not (1 <= len(line) <= MAX_CMD_LINE):
            return None
        if CTRL_RE.search(line):
            return None
        if not isinstance(frm, str) or not (1 <= len(frm) <= MAX_FROM_LEN):
            return None
        if CTRL_RE.search(frm):
            return None

    return data


class _PollClient:
    """Per-client state for long-poll message delivery."""

    def __init__(self, q: queue.Queue[bytes | object | None], last_seen: float, in_flight: bool, gen: int) -> None:
        self.q = q
        self.last_seen = last_seen
        self.in_flight = in_flight
        self.gen = gen


def _enqueue_drop_oldest(q: queue.Queue, item: object) -> None:
    """Push item into a bounded queue, dropping oldest entries if full."""
    while True:
        try:
            q.put_nowait(item)
            return
        except queue.Full:
            try:
                q.get_nowait()
            except queue.Empty:
                return


class RelayHTTPServer(ThreadingHTTPServer):
    """Threaded HTTP server holding role tokens, tunnel state, SSE/poll clients, and rate limiters."""

    daemon_threads = True
    allow_reuse_address = True
    request_queue_size = 16

    def __init__(
        self,
        server_address: tuple[str, int],
        p1_token: str,
        p2_token: str,
        root: Path = ROOT,
        tunnel: TunnelManager | None = None,
    ) -> None:
        self.p1_token = p1_token
        self.p2_token = p2_token
        self.root = root.resolve()
        self.tunnel = tunnel
        self.clients: dict[int, tuple[str, queue.Queue[bytes | None]]] = {}
        self.poll_clients: dict[str, _PollClient] = {}
        self.clients_lock = threading.Lock()
        self.conn_ids = itertools.count(1)
        self.stop_event = threading.Event()
        self.auth_limiter = SlidingRateLimiter(AUTH_RATE_LIMIT, AUTH_RATE_WINDOW)
        self.msg_limiter = SlidingRateLimiter(MSG_RATE_LIMIT, MSG_RATE_WINDOW)
        super().__init__(server_address, RelayHandler)

    def _prune_poll_clients_locked(self, now: float) -> None:
        expired = [
            cid for cid, entry in self.poll_clients.items()
            if not entry.in_flight and (now - entry.last_seen) > POLL_CLIENT_TTL
        ]
        for cid in expired:
            del self.poll_clients[cid]

    def broadcast(self, sender_cid: str, payload_bytes: bytes) -> None:
        with self.clients_lock:
            targets = [q for cid, q in self.clients.values() if cid != sender_cid]
        for q in targets:
            _enqueue_drop_oldest(q, payload_bytes)

    def broadcast_poll(self, sender_cid: str, json_bytes: bytes) -> None:
        now = time.monotonic()
        with self.clients_lock:
            self._prune_poll_clients_locked(now)
            targets = [entry.q for cid, entry in self.poll_clients.items() if cid != sender_cid]
        for q in targets:
            _enqueue_drop_oldest(q, json_bytes)

    def shutdown_clients(self) -> None:
        self.stop_event.set()
        with self.clients_lock:
            queues: list[queue.Queue] = [q for _, q in self.clients.values()]
            queues.extend(entry.q for entry in self.poll_clients.values())
        for q in queues:
            _enqueue_drop_oldest(q, None)


class RelayHandler(BaseHTTPRequestHandler):
    """Fail-closed static + SSE relay handler."""

    protocol_version = "HTTP/1.1"
    server: RelayHTTPServer

    def setup(self) -> None:
        super().setup()
        self.connection.settimeout(REQUEST_TIMEOUT)

    def version_string(self) -> str:
        return "oos"

    def log_request(self, code: int | str = "-", size: int | str = "-") -> None:
        # Never log query strings (which hold ?key=<TOKEN> on initial entry).
        raw_path = (getattr(self, "path", None) or "").split("?", 1)[0].split("#", 1)[0]
        cmd = _sanitize_log(getattr(self, "command", None) or "?")
        path = _sanitize_log(raw_path)
        self.log_message('"%s %s" %s %s', cmd, path, str(code), str(size))

    def log_message(self, format: str, *args: object) -> None:
        msg = _sanitize_log(format % args)
        super().log_message("%s", msg)

    def _send_security_headers(self, csp: str = CSP_STRICT) -> None:
        self.send_header("Referrer-Policy", "no-referrer")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Security-Policy", csp)

    def _send_text(
        self,
        code: int,
        body: str,
        extra_headers: list[tuple[str, str]] | None = None,
    ) -> None:
        # Close on errors to prevent keep-alive desync when POST bodies aren't drained.
        if code >= 400:
            self.close_connection = True
        raw = body.encode("utf-8")
        self.send_response(code)
        self._send_security_headers()
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        if self.close_connection:
            self.send_header("Connection", "close")
        if extra_headers:
            for k, v in extra_headers:
                self.send_header(k, v)
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(raw)

    def send_error(self, code: int, message: str | None = None, explain: str | None = None) -> None:
        # Override BaseHTTPRequestHandler HTML error pages; never reflect client input.
        self.close_connection = True
        self._send_text(code, f"HTTP {code}")

    def _is_direct_local(self) -> bool:
        return (
            self.client_address[0] in ("127.0.0.1", "::1")
            and not any(h in self.headers for h in PROXY_HEADERS)
        )

    def _client_source_key(self) -> str:
        # Behind cloudflared all sockets come from 127.0.0.1; CF-Connecting-IP isolates remote IPs.
        cf_ip = (self.headers.get("CF-Connecting-IP") or "").strip()
        return cf_ip[:64] if cf_ip else self.client_address[0]

    def _auth_role(self) -> str | None:
        # Check session cookie first so valid sessions are never locked out by unauth floods.
        cookie_val = _get_cookie(self.headers.get("Cookie", ""), "oos_session")
        if cookie_val is not None:
            match_p1 = hmac.compare_digest(cookie_val, self.server.p1_token)
            match_p2 = hmac.compare_digest(cookie_val, self.server.p2_token)
            if match_p1:
                return "p1"
            if match_p2:
                return "p2"

        retry = self.server.auth_limiter.hit(self._client_source_key())
        if retry > 0:
            self._send_text(429, "Too Many Requests", [("Retry-After", str(retry))])
        else:
            self._send_text(403, "Forbidden")
        return None

    def _handle_entry_key(self, raw_path: str, raw_query: str) -> bool:
        """Handle ?key=<TOKEN> on entry HTML routes. Returns True if response was sent."""
        if self.command != "GET" or raw_path not in ALLOWED_EXACT:
            return False
        qs = parse_qs(raw_query, keep_blank_values=True)
        if "key" not in qs:
            return False

        src = self._client_source_key()
        is_local = self._is_direct_local()
        if not is_local:
            retry = self.server.auth_limiter.retry_after(src)
            if retry > 0:
                self._send_text(429, "Too Many Requests", [("Retry-After", str(retry))])
                return True

        keys = qs["key"]
        matched_token: str | None = None
        matched_role = "p1"
        if len(keys) == 1:
            candidate = keys[0]
            match_p1 = hmac.compare_digest(candidate, self.server.p1_token)
            match_p2 = hmac.compare_digest(candidate, self.server.p2_token)
            if raw_path == "/index-3d.html":
                if match_p1:
                    matched_token = self.server.p1_token
                    matched_role = "p1"
            elif raw_path == "/cli.html":
                if match_p1:
                    matched_token = self.server.p1_token
                    matched_role = "p1"
                elif match_p2:
                    matched_token = self.server.p2_token
                    matched_role = "p2"

        if matched_token is not None:
            if is_local:
                self.server.auth_limiter.clear(src)
            is_https = self.headers.get("X-Forwarded-Proto", "").strip().lower() == "https"
            secure_attr = "; Secure" if is_https else ""
            # Serve 200 directly (not 302) so cross-site link clicks commit origin & SameSite=Strict cookies immediately.
            self._handle_static(
                raw_path,
                matched_role,
                extra_headers=[
                    (
                        "Set-Cookie",
                        f"oos_session={matched_token}; HttpOnly; SameSite=Strict; Path=/{secure_attr}",
                    ),
                    ("Set-Cookie", f"oos_relay=1; SameSite=Strict; Path=/{secure_attr}"),
                ],
            )
            return True

        retry = self.server.auth_limiter.hit(src)
        if retry > 0:
            self._send_text(429, "Too Many Requests", [("Retry-After", str(retry))])
        else:
            self._send_text(403, "Forbidden")
        return True

    def do_GET(self) -> None:
        raw_path, _, raw_query = self.path.partition("?")
        raw_path = raw_path.split("#", 1)[0]

        if raw_path == "/favicon.ico":
            self.send_response(204)
            self._send_security_headers()
            self.send_header("Content-Length", "0")
            self.end_headers()
            return

        if self._handle_entry_key(raw_path, raw_query):
            return
        role = self._auth_role()
        if role is None:
            return

        if raw_path == "/api/invite":
            self._handle_invite(role)
            return

        if raw_path == "/api/events":
            self._handle_sse(raw_query)
            return

        if raw_path == "/api/poll":
            self._handle_poll(raw_query)
            return

        self._handle_static(raw_path, role)

    def do_POST(self) -> None:
        raw_path, _, _ = self.path.partition("?")
        raw_path = raw_path.split("#", 1)[0]

        role = self._auth_role()
        if role is None:
            return

        if raw_path != "/api/msg":
            self._send_text(404, "Not Found")
            return

        self._handle_post_msg(role)

    def _handle_invite(self, role: str) -> None:
        if role != "p1":
            self._send_text(403, "Forbidden")
            return
        if self.headers.get("X-Requested-With") != "oos-relay":
            self._send_text(403, "Forbidden")
            return
        if not self._is_direct_local():
            self._send_text(403, "Forbidden")
            return

        bound_port = self.server.server_address[1]
        local_url = f"http://127.0.0.1:{bound_port}/cli.html?key={self.server.p2_token}"
        if self.server.tunnel is not None:
            status, origin = self.server.tunnel.snapshot()
        else:
            status, origin = ("disabled", None)
        tunnel_url = f"{origin}/cli.html?key={self.server.p2_token}" if origin else None

        body = json.dumps(
            {"status": status, "localUrl": local_url, "tunnelUrl": tunnel_url},
            allow_nan=False,
            separators=(",", ":"),
        ).encode("utf-8")
        self.send_response(200)
        self._send_security_headers(CSP_STRICT)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _handle_static(
        self,
        raw_path: str,
        role: str,
        extra_headers: list[tuple[str, str]] | None = None,
    ) -> None:
        if role == "p2" and not is_p2_allowed_path(raw_path):
            self._send_text(403, "Forbidden")
            return

        resolved = resolve_static_path(raw_path, self.server.root)
        if resolved is None:
            self._send_text(404, "Not Found")
            return

        ctype = MIME_TYPES[resolved.suffix.lower()]
        flags = os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0)
        try:
            fd = os.open(resolved, flags)
            with os.fdopen(fd, "rb") as f:
                data = f.read()
        except OSError:
            self._send_text(404, "Not Found")
            return

        csp = CSP_INDEX_3D if resolved == self.server.root / "index-3d.html" else CSP_STRICT
        self.send_response(200)
        self._send_security_headers(csp)
        self.send_header("Content-Type", ctype)
        self.send_header("Content-Length", str(len(data)))
        if extra_headers:
            for k, v in extra_headers:
                self.send_header(k, v)
        self.end_headers()
        self.wfile.write(data)

    def _handle_sse(self, raw_query: str) -> None:
        qs = parse_qs(raw_query, keep_blank_values=True)
        cids = qs.get("cid")
        if not cids or len(cids) != 1 or not CID_RE.fullmatch(cids[0]):
            self._send_text(400, "Invalid cid")
            return
        cid = cids[0]

        q: queue.Queue[bytes | None] = queue.Queue(maxsize=SSE_QUEUE_SIZE)
        with self.server.clients_lock:
            if len(self.server.clients) >= MAX_CLIENTS:
                self._send_text(503, "Too Many Clients")
                return
            conn_id = next(self.server.conn_ids)
            self.server.clients[conn_id] = (cid, q)

        self.close_connection = True
        try:
            self.send_response(200)
            self._send_security_headers()
            self.send_header("Content-Type", "text/event-stream; charset=utf-8")
            self.send_header("X-Accel-Buffering", "no")
            self.end_headers()
            # Bounded write timeout for dead peers; queue timeout drives 15s keepalive pings.
            self.connection.settimeout(30.0)
            self.wfile.write(b": ok\n\n")
            self.wfile.flush()
            last_ping = time.monotonic()

            while not self.server.stop_event.is_set():
                try:
                    item = q.get(timeout=1.0)
                except queue.Empty:
                    if self._peer_closed():
                        break
                    if time.monotonic() - last_ping >= SSE_PING_INTERVAL:
                        self.wfile.write(b": ping\n\n")
                        self.wfile.flush()
                        last_ping = time.monotonic()
                    continue
                if item is None:
                    break
                self.wfile.write(item)
                self.wfile.flush()
                last_ping = time.monotonic()
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, TimeoutError, OSError):
            pass
        finally:
            with self.server.clients_lock:
                self.server.clients.pop(conn_id, None)

    def _peer_closed(self) -> bool:
        try:
            readable, _, _ = select.select([self.connection], [], [], 0)
            if readable:
                peek = self.connection.recv(1, socket.MSG_PEEK | getattr(socket, "MSG_DONTWAIT", 0))
                return peek == b""
        except BlockingIOError:
            return False
        except OSError:
            return True
        return False

    def _drain_poll_queue(self, q: queue.Queue, batch: list[bytes]) -> bool:
        """Drain ready byte items from q into batch. Returns False if shutdown sentinel seen."""
        while len(batch) < SSE_QUEUE_SIZE:
            try:
                item = q.get_nowait()
            except queue.Empty:
                return True
            if item is _POLL_SUPERSEDED:
                continue
            if item is None:
                return False
            if isinstance(item, bytes):
                batch.append(item)
        return True

    def _handle_poll(self, raw_query: str) -> None:
        if self.headers.get("X-Requested-With") != "oos-relay":
            self._send_text(403, "Forbidden")
            return

        qs = parse_qs(raw_query, keep_blank_values=True)
        cids = qs.get("cid")
        if not cids or len(cids) != 1 or not CID_RE.fullmatch(cids[0]):
            self._send_text(400, "Invalid cid")
            return
        cid = cids[0]

        now = time.monotonic()
        with self.server.clients_lock:
            self.server._prune_poll_clients_locked(now)
            existing = self.server.poll_clients.get(cid)
            if existing is not None:
                existing.gen += 1
                my_gen = existing.gen
                existing.in_flight = True
                existing.last_seen = now
                entry = existing
                try:
                    entry.q.put_nowait(_POLL_SUPERSEDED)
                except queue.Full:
                    pass
            else:
                if len(self.server.clients) + len(self.server.poll_clients) >= MAX_CLIENTS:
                    idle = [
                        (e.last_seen, k)
                        for k, e in self.server.poll_clients.items()
                        if not e.in_flight
                    ]
                    if idle:
                        idle.sort()
                        del self.server.poll_clients[idle[0][1]]
                if len(self.server.clients) + len(self.server.poll_clients) >= MAX_CLIENTS:
                    self._send_text(503, "Too Many Clients")
                    return
                entry = _PollClient(
                    q=queue.Queue(maxsize=SSE_QUEUE_SIZE),
                    last_seen=now,
                    in_flight=True,
                    gen=1,
                )
                my_gen = 1
                self.server.poll_clients[cid] = entry

        self.connection.settimeout(POLL_TIMEOUT + 10.0)
        batch: list[bytes] = []
        peer_gone = False
        try:
            keep_going = self._drain_poll_queue(entry.q, batch)
            if keep_going and not batch and not self.server.stop_event.is_set():
                deadline = time.monotonic() + POLL_TIMEOUT
                while not self.server.stop_event.is_set() and entry.gen == my_gen:
                    if self._peer_closed():
                        peer_gone = True
                        break
                    remaining = deadline - time.monotonic()
                    if remaining <= 0:
                        break
                    try:
                        item = entry.q.get(timeout=min(1.0, remaining))
                    except queue.Empty:
                        continue
                    if item is _POLL_SUPERSEDED:
                        continue
                    if item is None:
                        break
                    if isinstance(item, bytes):
                        batch.append(item)
                        self._drain_poll_queue(entry.q, batch)
                        break
        except (BrokenPipeError, ConnectionResetError, ConnectionAbortedError, TimeoutError, OSError):
            peer_gone = True
        finally:
            with self.server.clients_lock:
                cur = self.server.poll_clients.get(cid)
                if cur is entry and entry.gen == my_gen:
                    if peer_gone:
                        self.server.poll_clients.pop(cid, None)
                    else:
                        entry.in_flight = False
                        entry.last_seen = time.monotonic()

        if peer_gone:
            self.close_connection = True
            return

        body = b'{"messages":[' + b",".join(batch) + b"]}"
        self.send_response(200)
        self._send_security_headers(CSP_STRICT)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _handle_post_msg(self, role: str) -> None:
        retry = self.server.msg_limiter.hit()
        if retry > 0:
            self._send_text(429, "Too Many Requests", [("Retry-After", str(retry))])
            return

        if self.headers.get("X-Requested-With") != "oos-relay":
            self._send_text(403, "Forbidden")
            return

        ctype = self.headers.get("Content-Type", "").split(";", 1)[0].strip().lower()
        if ctype != "application/json":
            self._send_text(403, "Forbidden")
            return

        cid_headers = self.headers.get_all("X-Client-Id") or []
        sender_cid = cid_headers[0] if len(cid_headers) == 1 else ""
        if not CID_RE.fullmatch(sender_cid):
            self._send_text(400, "Invalid X-Client-Id")
            return

        if "Transfer-Encoding" in self.headers:
            self.close_connection = True
            self._send_text(400, "Chunked encoding not supported")
            return

        cl_headers = self.headers.get_all("Content-Length") or []
        if not cl_headers:
            self.close_connection = True
            self._send_text(411, "Length Required")
            return
        if len(cl_headers) != 1:
            self.close_connection = True
            self._send_text(400, "Duplicate Content-Length")
            return
        cl_str = cl_headers[0].strip()
        if not INT_RE.fullmatch(cl_str):
            self.close_connection = True
            self._send_text(400, "Invalid Content-Length")
            return
        cl = int(cl_str)
        if cl <= 0:
            self.close_connection = True
            self._send_text(400, "Invalid Content-Length")
            return
        if cl > MAX_MSG_BYTES:
            self.close_connection = True
            self._send_text(413, "Payload Too Large")
            return

        try:
            raw_body = self.rfile.read(cl)
        except (TimeoutError, OSError):
            self.close_connection = True
            self._send_text(400, "Incomplete body")
            return
        if len(raw_body) != cl:
            self.close_connection = True
            self._send_text(400, "Incomplete body")
            return

        data = validate_relay_message(raw_body)
        if data is None:
            self._send_text(400, "Invalid payload")
            return

        if role == "p2" and data["type"] not in P2_ALLOWED_TYPES:
            self._send_text(403, "Forbidden")
            return

        serialized = json.dumps(data, allow_nan=False, separators=(",", ":"))
        json_bytes = serialized.encode("utf-8")
        frame = b"data: " + json_bytes + b"\n\n"
        self.server.broadcast(sender_cid, frame)
        self.server.broadcast_poll(sender_cid, json_bytes)

        self.send_response(204)
        self._send_security_headers()
        self.send_header("Content-Length", "0")
        self.end_headers()


def main() -> None:
    parser = argparse.ArgumentParser(description="De-sync Re-sync local HTTP + SSE relay server")
    parser.add_argument("--host", default="127.0.0.1", help="Bind host (default: 127.0.0.1)")
    parser.add_argument("--port", type=int, default=8765, help="Bind port (default: 8765)")
    parser.add_argument("--p1-token", default=None, help="Optional P1 host auth token (testing)")
    parser.add_argument("--p2-token", default=None, help="Optional P2 guest auth token (testing)")
    parser.add_argument("--no-tunnel", action="store_true", help="Disable auto-starting cloudflared")
    parser.add_argument("--no-browser", action="store_true", help="Do not open P1 URL in default browser")
    args = parser.parse_args()

    p1_token = args.p1_token if args.p1_token else secrets.token_urlsafe(24)
    p2_token = args.p2_token if args.p2_token else secrets.token_urlsafe(24)

    tunnel_enabled = (not args.no_tunnel) and (args.host in LOOPBACK_HOSTS)
    server = RelayHTTPServer((args.host, args.port), p1_token=p1_token, p2_token=p2_token)
    bound_host, bound_port = server.server_address[:2]

    tunnel = TunnelManager(bound_port, p2_token=p2_token, enabled=tunnel_enabled)
    server.tunnel = tunnel
    atexit.register(tunnel.stop)

    def _on_sigterm(_signum: int, _frame: object) -> None:
        tunnel.stop()
        raise SystemExit(0)

    if threading.current_thread() is threading.main_thread():
        signal.signal(signal.SIGTERM, _on_sigterm)

    tunnel.start()
    tunnel_status, _ = tunnel.snapshot()

    p1_url = f"http://{bound_host}:{bound_port}/index-3d.html?key={p1_token}"
    print(f"De-sync Re-sync relay listening on http://{bound_host}:{bound_port}", flush=True)
    print(f"  P1 Local URL : {p1_url}", flush=True)
    print(f"  P2 Local URL : http://{bound_host}:{bound_port}/cli.html?key={p2_token}", flush=True)
    if tunnel_status == "unavailable":
        print("  P2 Tunnel    : cloudflared not found (local-only mode)", flush=True)
    elif tunnel_status == "disabled":
        print("  P2 Tunnel    : disabled", flush=True)
    elif tunnel_status == "starting":
        print("  P2 Tunnel    : starting cloudflared...", flush=True)
    print("Press Ctrl+C to stop.", flush=True)

    if not args.no_browser:
        threading.Thread(target=webbrowser.open, args=(p1_url,), daemon=True).start()

    try:
        server.serve_forever()
    except (KeyboardInterrupt, SystemExit):
        pass
    finally:
        tunnel.stop()
        server.shutdown_clients()
        server.server_close()


if __name__ == "__main__":
    main()
