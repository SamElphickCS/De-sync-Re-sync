// P2 Console CLI host feature: listens on BroadcastChannel('oos-p2-cli') for cli.html,
// executes commands against js/desync.js, and broadcasts desync state back.
if (typeof history !== 'undefined' && typeof location !== 'undefined' && location.search) {
  history.replaceState(null, '', location.pathname);
}
import { S } from '../state.js';
import { on } from '../events.js';
import {
  DESYNC_COLORS, getDesyncState, setDesync, triggerSnap, resetDesync,
  toggleTemporalAnchor, stepSpatialDesync, toggleUnderclock, toggleInvincible,
} from '../desync.js';
import { createBus, isRelayMode } from '../cli/bus.js';
import { createRunner } from '../cli/runner.js';

const desyncApi = {
  DESYNC_COLORS, getDesyncState, setDesync, triggerSnap, resetDesync,
  toggleTemporalAnchor, stepSpatialDesync, toggleUnderclock, toggleInvincible,
};
const runner = createRunner();
const bus = createBus();

let hasRemote = false;
let syncTimer = 0;

const broadcastState = (extra = {}) => bus.send({ type: 'state', state: getDesyncState(), ...extra });

const CTRL_CHARS_RE = /[\x00-\x1f\x7f]/;

bus.onMessage(msg => {
  if (!msg || typeof msg !== 'object' || Array.isArray(msg)) return;
  if (msg.type === 'hello') {
    hasRemote = true;
    broadcastState();
  } else if (msg.type === 'cmd') {
    if (
      typeof msg.line !== 'string' ||
      msg.line.length === 0 ||
      msg.line.length > 200 ||
      CTRL_CHARS_RE.test(msg.line) ||
      typeof msg.from !== 'string' ||
      msg.from.length === 0 ||
      msg.from.length > 32 ||
      CTRL_CHARS_RE.test(msg.from)
    ) {
      return;
    }
    hasRemote = true;
    if (S.playerMode !== 'two' && msg.line.trim().toLowerCase() !== 'status') {
      bus.send({
        type: 'result',
        from: msg.from,
        ok: false,
        error: 'SINGLE_PLAYER_MODE :: Switch game to TWO PLAYER mode to use console abilities.',
        state: getDesyncState(),
      });
      return;
    }
    const res = runner.execute(msg.line, desyncApi);
    const state = res.state || getDesyncState();
    bus.send({ type: 'result', from: msg.from, ...res, state });
  }
});

on('desyncChange', () => broadcastState());
on('levelStart', () => broadcastState());
on('snap', () => broadcastState());

// Let any already-open cli.html window auto-link immediately when P1 loads/reloads
broadcastState({ boot: true });

const openBtn = document.getElementById('openP2');
let copyBtn = null;
function syncP2Controls() {
  const show = S.playerMode === 'two';
  if (openBtn) openBtn.style.display = show ? '' : 'none';
  if (copyBtn) copyBtn.style.display = show ? '' : 'none';
}
on('modeChange', () => { syncP2Controls(); broadcastState(); });
syncP2Controls();
if (openBtn) {
  openBtn.addEventListener('click', () => {
    window.open('cli.html', 'oos-p2-cli', 'popup,width=600,height=680');
  });

  if (isRelayMode()) {
    const TUNNEL_URL_RE = /^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.trycloudflare\.com\/cli\.html\?key=[A-Za-z0-9_-]{16,128}$/;
    const LOCAL_URL_RE = /^http:\/\/127\.0\.0\.1:[0-9]{1,5}\/cli\.html\?key=[A-Za-z0-9_-]{16,128}$/;

    copyBtn = document.createElement('button');
    copyBtn.id = 'copyP2Invite';
    copyBtn.type = 'button';
    copyBtn.disabled = true;
    copyBtn.textContent = 'P2 LINK: STARTING...';
    Object.assign(copyBtn.style, {
      position: 'fixed',
      left: '16px',
      bottom: '46px',
      zIndex: '40',
      pointerEvents: 'auto',
      background: 'rgba(7,9,16,.75)',
      color: 'var(--cyan)',
      border: '1px solid rgba(62,242,255,.45)',
      font: '11px/1 ui-monospace,monospace',
      letterSpacing: '.14em',
      padding: '6px 10px',
      cursor: 'wait',
      opacity: '0.7',
    });
    openBtn.insertAdjacentElement('afterend', copyBtn);
    syncP2Controls();

    let activeUrl = null;
    let idleLabel = 'COPY P2 LINK';
    let attempts = 0;
    let pollTimer = null;
    let copiedTimer = null;
    let stopped = false;

    const setBtnState = (label, { disabled = false, title = '' } = {}) => {
      copyBtn.textContent = label;
      copyBtn.disabled = disabled;
      copyBtn.title = title;
      copyBtn.style.cursor = disabled ? 'wait' : 'pointer';
      copyBtn.style.opacity = disabled ? '0.7' : '1';
    };

    const stopPolling = () => {
      stopped = true;
      clearTimeout(pollTimer);
      pollTimer = null;
    };

    const showLocalFallback = localUrl => {
      if (!LOCAL_URL_RE.test(localUrl || '')) {
        copyBtn.remove();
        return;
      }
      activeUrl = localUrl;
      idleLabel = 'COPY LOCAL P2 LINK';
      setBtnState(idleLabel, {
        disabled: false,
        title: 'Local P2 link only. Install cloudflared and restart server.py for two-computer play.',
      });
    };

    copyBtn.addEventListener('click', async () => {
      if (!activeUrl) return;
      let copied = false;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(activeUrl);
          copied = true;
        }
      } catch (_) {}
      if (!copied) {
        window.prompt('Copy P2 invite link:', activeUrl);
        copied = true;
      }
      if (copied) {
        clearTimeout(copiedTimer);
        copyBtn.textContent = 'COPIED P2 LINK ✓';
        copiedTimer = setTimeout(() => {
          copyBtn.textContent = idleLabel;
        }, 2000);
      }
    });

    async function pollInvite() {
      if (stopped || attempts >= 20) return;
      attempts += 1;
      try {
        const res = await fetch('/api/invite', {
          method: 'GET',
          credentials: 'same-origin',
          headers: { 'X-Requested-With': 'oos-relay' },
        });
        if (res.status === 403) {
          stopPolling();
          copyBtn.remove();
          return;
        }
        if (!res.ok) {
          stopPolling();
          copyBtn.remove();
          return;
        }
        const data = await res.json();
        const status = data?.status;
        if (status === 'ready' && TUNNEL_URL_RE.test(data?.tunnelUrl || '')) {
          stopPolling();
          activeUrl = data.tunnelUrl;
          idleLabel = 'COPY P2 LINK';
          setBtnState(idleLabel, {
            disabled: false,
            title: 'Copy Cloudflare tunnel invite link for Player 2',
          });
          return;
        }
        if (status === 'starting') {
          if (attempts < 20 && !stopped) {
            setBtnState('P2 LINK: STARTING...', {
              disabled: true,
              title: 'Starting Cloudflare tunnel for Player 2...',
            });
            pollTimer = setTimeout(pollInvite, 1500);
          } else {
            stopPolling();
            showLocalFallback(data?.localUrl);
          }
          return;
        }
        stopPolling();
        showLocalFallback(data?.localUrl);
      } catch (_) {
        stopPolling();
        copyBtn.remove();
      }
    }

    window.addEventListener('pagehide', () => {
      stopPolling();
      clearTimeout(copiedTimer);
    });
    pollInvite();
  }
}

export function tick(dt) {
  if (!hasRemote) return;
  syncTimer += dt;
  if (syncTimer >= 0.25) {
    syncTimer = 0;
    broadcastState();
  }
}
