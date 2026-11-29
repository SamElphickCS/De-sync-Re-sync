// Transport seam for P2 CLI: authenticated HTTP long-poll/POST relay when served by server.py,
// BroadcastChannel in local static serving, or in-memory fallback for tests.

const fallbackHubs = new Map();

function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function stripProtoKeys(k, v) {
  return k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v;
}

export function isRelayMode() {
  return (
    typeof document !== 'undefined' &&
    typeof location !== 'undefined' &&
    (location.protocol === 'http:' || location.protocol === 'https:') &&
    /(?:^|;\s*)oos_relay=1(?:;|$)/.test(document.cookie)
  );
}

export function createBus(channelName = 'oos-p2-cli') {
  const listeners = new Set();
  const dispatch = msg => {
    for (const fn of listeners) {
      try { fn(msg); } catch (e) { console.error('[cli-bus]', e); }
    }
  };

  if (isRelayMode()) {
    const cid = 'c-' + Math.random().toString(36).slice(2, 10);
    const pollUrl = '/api/poll?cid=' + encodeURIComponent(cid);
    let authDead = false;
    let closed = false;
    let backoffMs = 250;
    let activeController = null;
    let retryTimer = null;

    const scheduleNext = delayMs => {
      if (closed || authDead) return;
      retryTimer = setTimeout(() => {
        retryTimer = null;
        poll();
      }, delayMs);
    };

    async function poll() {
      if (closed || authDead) return;
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      activeController = controller;
      try {
        const res = await fetch(pollUrl, {
          method: 'GET',
          credentials: 'same-origin',
          cache: 'no-store',
          headers: { 'X-Requested-With': 'oos-relay' },
          signal: controller ? controller.signal : undefined,
        });
        if (activeController === controller) activeController = null;
        if (closed || authDead) return;
        if (res.status === 403) {
          authDead = true;
          return;
        }
        if (!res.ok) {
          const wait = backoffMs;
          backoffMs = Math.min(3000, backoffMs * 2);
          scheduleNext(wait);
          return;
        }
        backoffMs = 250;
        const text = await res.text();
        if (closed || authDead) return;
        try {
          const parsed = JSON.parse(text, stripProtoKeys);
          if (isPlainObject(parsed) && Array.isArray(parsed.messages)) {
            for (const item of parsed.messages) {
              if (isPlainObject(item)) dispatch(item);
            }
          }
        } catch (_) {}
        poll();
      } catch (_) {
        if (activeController === controller) activeController = null;
        if (closed || authDead) return;
        const wait = backoffMs;
        backoffMs = Math.min(3000, backoffMs * 2);
        scheduleNext(wait);
      }
    }

    poll();

    return {
      send(msg) {
        if (closed || authDead) return;
        try {
          fetch('/api/msg', {
            method: 'POST',
            credentials: 'same-origin',
            headers: {
              'Content-Type': 'application/json',
              'X-Requested-With': 'oos-relay',
              'X-Client-Id': cid,
            },
            body: JSON.stringify(msg),
          })
            .then(res => {
              if (res.status === 403) {
                authDead = true;
                try { activeController?.abort(); } catch (_) {}
              }
            })
            .catch(() => {});
        } catch (_) {}
      },
      onMessage(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      close() {
        closed = true;
        authDead = true;
        if (retryTimer !== null) {
          clearTimeout(retryTimer);
          retryTimer = null;
        }
        try { activeController?.abort(); } catch (_) {}
        activeController = null;
        listeners.clear();
      },
    };
  }

  if (typeof BroadcastChannel !== 'undefined') {
    const bc = new BroadcastChannel(channelName);
    bc.onmessage = e => dispatch(e.data);
    return {
      send(msg) { try { bc.postMessage(msg); } catch (_) {} },
      onMessage(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      close() { listeners.clear(); try { bc.close(); } catch (_) {} },
    };
  }

  if (!fallbackHubs.has(channelName)) fallbackHubs.set(channelName, new Set());
  const peers = fallbackHubs.get(channelName);
  const peer = { dispatch };
  peers.add(peer);
  return {
    send(msg) { for (const other of peers) if (other !== peer) other.dispatch(msg); },
    onMessage(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    close() { peers.delete(peer); listeners.clear(); },
  };
}
