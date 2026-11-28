// Transport seam for P2 CLI: authenticated SSE/POST relay when served by server.py,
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
    let authDead = false;
    const es = new EventSource('/api/events?cid=' + encodeURIComponent(cid));
    es.onmessage = e => {
      try {
        const parsed = JSON.parse(e.data, stripProtoKeys);
        if (isPlainObject(parsed)) dispatch(parsed);
      } catch (_) {}
    };
    es.onerror = () => {
      if (es.readyState === EventSource.CLOSED) authDead = true;
    };
    return {
      send(msg) {
        if (authDead) return;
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
                try { es.close(); } catch (_) {}
              }
            })
            .catch(() => {});
        } catch (_) {}
      },
      onMessage(fn) { listeners.add(fn); return () => listeners.delete(fn); },
      close() { authDead = true; listeners.clear(); try { es.close(); } catch (_) {} },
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
