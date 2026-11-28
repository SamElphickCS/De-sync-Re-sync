// Minimal BroadcastChannel transport seam for P2 CLI.
// Swap createBus() for a WebSocket implementation keeping { send(msg), onMessage(fn), close() }
// to move P2 onto a separate device later.

const fallbackHubs = new Map();

export function createBus(channelName = 'oos-p2-cli') {
  const listeners = new Set();
  const dispatch = msg => {
    for (const fn of listeners) {
      try { fn(msg); } catch (e) { console.error('[cli-bus]', e); }
    }
  };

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
