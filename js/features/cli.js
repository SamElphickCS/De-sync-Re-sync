// P2 Console CLI host feature: listens on BroadcastChannel('oos-p2-cli') for cli.html,
// executes commands against js/desync.js, and broadcasts desync state back.
import { on } from '../events.js';
import { DESYNC_COLORS, getDesyncState, setDesync, triggerSnap, resetDesync } from '../desync.js';
import { createBus } from '../cli/bus.js';
import { createRunner } from '../cli/runner.js';

const desyncApi = { DESYNC_COLORS, getDesyncState, setDesync, triggerSnap, resetDesync };
const runner = createRunner();
const bus = createBus();

let hasRemote = false;
let syncTimer = 0;

const broadcastState = (extra = {}) => bus.send({ type: 'state', state: getDesyncState(), ...extra });

bus.onMessage(msg => {
  if (!msg) return;
  if (msg.type === 'hello') {
    hasRemote = true;
    broadcastState();
  } else if (msg.type === 'cmd') {
    hasRemote = true;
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
if (openBtn) {
  openBtn.addEventListener('click', () => {
    window.open('cli.html', 'oos-p2-cli', 'popup,width=600,height=680');
  });
}

export function tick(dt) {
  if (!hasRemote) return;
  syncTimer += dt;
  if (syncTimer >= 0.25) {
    syncTimer = 0;
    broadcastState();
  }
}
