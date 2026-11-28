if (typeof history !== 'undefined' && typeof location !== 'undefined' && location.search) {
  history.replaceState(null, '', location.pathname);
}

import { createBus } from './bus.js';
import { createRunner } from './runner.js';
import { createTerminal } from './terminal.js';

const bus = createBus();
const runner = createRunner();
const term = createTerminal(document.getElementById('app'), { bus, runner });
term.focus();

// Handshake with P1's index-3d.html window (including if P1 reloads or link drops)
let lastStateAt = 0;
bus.onMessage(msg => {
  if (msg?.state) lastStateAt = Date.now();
  if (msg?.boot) bus.send({ type: 'hello' });
});
bus.send({ type: 'hello' });
const ping = setInterval(() => {
  if (Date.now() - lastStateAt > 2500) bus.send({ type: 'hello' });
}, 1500);
window.addEventListener('pagehide', () => {
  clearInterval(ping);
  bus.close();
});
