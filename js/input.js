// Keyboard + mouse input.
import { S } from './state.js';
import { $ } from './util.js';
import { LEVELS } from './levels/index.js';
import { loadLevel, startNewRun } from './game.js';
import { audio } from './audio.js';
import { hideOverlay } from './hud.js';
import { emit } from './events.js';
import { isDevToolsOpen, toggleDevTools } from './features/devtools.js';
import { settings } from './settings.js';

export function setupInput(canvas) {
  const locked = () => document.pointerLockElement === canvas;
  const lock = () => { try { const p = canvas.requestPointerLock(); if (p && p.catch) p.catch(() => {}); } catch (e) {} };

  addEventListener('keydown', e => {
    if (e.code === 'Escape' && isDevToolsOpen()) {
      toggleDevTools(false);
      return;
    }
    if (e.target && e.target.closest && e.target.closest('#devtools')) return;
    if (e.target && e.target.closest && e.target.closest('#pauseMenu') && e.code !== 'Tab' && e.code !== 'Escape') return;
    if (['Tab', 'Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    if (e.repeat) return;
    S.keys.add(e.code);
    emit('key', { code: e.code });
    if (S.state === 'end' && e.code === 'KeyR') { hideOverlay(); startNewRun(); return; }
    if (S.state !== 'play' && S.state !== 'won') return;
    if (e.code === 'KeyQ' || e.code === 'KeyE') S.wantSnap = true;
    if (e.code === 'Space') S.jumpBuffer = 0.12;
    if (e.code === 'KeyR') loadLevel(S.levelIdx);
    const n = parseInt(e.key, 10);
    if (n >= 1 && n <= LEVELS.length && !S.keys.has('KeyL') && !S.keys.has('KeyT')) loadLevel(n - 1);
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
    if (S.state === 'paused') return;
    if (!locked() && !(e.buttons & 1)) return;
    const sens = (settings.mouseSensitivity ?? 1.0) * 0.0025;
    S.yaw -= e.movementX * sens;
    S.pitch = Math.max(-0.25, Math.min(1.2, S.pitch + e.movementY * sens));
  });

  $('overlay').addEventListener('click', () => {
    audio(); lock(); hideOverlay();
    if (S.state === 'menu' || S.state === 'end') startNewRun();
  });
}
