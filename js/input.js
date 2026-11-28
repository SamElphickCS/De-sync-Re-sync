// Keyboard + mouse input.
import { S } from './state.js';
import { $ } from './util.js';
import { getLevels, loadLevel, openMenu } from './game.js';
import { audio } from './audio.js';
import { hideOverlay } from './hud.js';
import { emit } from './events.js';
import { isDevToolsOpen, toggleDevTools } from './features/devtools.js';

export function setupInput(canvas) {
  const locked = () => document.pointerLockElement === canvas;
  const lock = () => { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {} };

  addEventListener('keydown', e => {
    if (e.code === 'Escape' && isDevToolsOpen()) {
      toggleDevTools(false);
      return;
    }
    if (e.target && e.target.closest && e.target.closest('#devtools')) return;
    if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    S.keys.add(e.code);
    emit('key', { code: e.code });
    if (S.state === 'end' && e.code === 'KeyR') { hideOverlay(); loadLevel(0); return; }
    if (e.code === 'KeyM' && S.state === 'play') { openMenu(); return; }
    if (S.state !== 'play' && S.state !== 'won') return;
    if (e.code === 'KeyQ' || e.code === 'KeyE') S.wantSnap = true;
    if (e.code === 'Space') S.jumpBuffer = 0.12;
    if (e.code === 'KeyR') loadLevel(S.levelIdx);
    const n = parseInt(e.key, 10);
    const levels = getLevels();
    if (n >= 1 && n <= levels.length && S.levelPack === 'test' && !S.keys.has('KeyL') && !S.keys.has('KeyT')) loadLevel(n - 1);
  });
  addEventListener('keyup', e => S.keys.delete(e.code));
  addEventListener('blur', () => S.keys.clear());

  canvas.addEventListener('mousedown', e => {
    audio();
    if (S.state !== 'play') return;
    if (locked()) S.wantSnap = true; else if (e.button === 0) lock();
  });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('mousemove', e => {
    if (!locked() && !(e.buttons & 1)) return;
    S.yaw -= e.movementX * 0.0025;
    S.pitch = Math.max(-0.25, Math.min(1.2, S.pitch + e.movementY * 0.0025));
  });

  const startPack = (pack) => (e) => {
    e.stopPropagation();
    audio(); lock(); hideOverlay();
    loadLevel(0, pack);
  };
  $('btnMain')?.addEventListener('click', startPack('main'));
  $('btnTest')?.addEventListener('click', startPack('test'));

  $('overlay').addEventListener('click', () => {
    if (S.state !== 'end') return;
    audio(); lock(); hideOverlay();
    loadLevel(0);
  });
}
