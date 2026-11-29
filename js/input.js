// Keyboard + mouse input.
import { S } from './state.js';
import { $ } from './util.js';
import { getLevels, loadLevel, openMenu, setPlayerMode } from './game.js';
import { audio } from './audio.js';
import { banner, hideOverlay } from './hud.js';
import { emit } from './events.js';
import { isDevToolsOpen, toggleDevTools } from './features/devtools.js';
import { toggleTemporalAnchor, stepSpatialDesync, toggleUnderclock, toggleInvincible } from './desync.js';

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
    if (S.bossPopup) {
      emit('bossPopupDismiss');
      return;
    }
    S.keys.add(e.code);
    emit('key', { code: e.code });
    if (S.state === 'end' && e.code === 'KeyR') { hideOverlay(); loadLevel(0); return; }
    if (S.state === 'menu' && e.code === 'KeyT') { audio(); lock(); hideOverlay(); loadLevel(0, 'test'); return; }   // hidden: sandbox test levels
    if (e.code === 'KeyM' && S.state === 'play') { openMenu(); return; }
    if (S.state !== 'play' && S.state !== 'won') return;
    if (S.playerMode !== 'two' && (e.code === 'KeyQ' || e.code === 'KeyE')) S.wantSnap = true;
    if (e.code === 'Space') S.jumpBuffer = 0.12;
    if (e.code === 'KeyR') loadLevel(S.levelIdx, undefined, !e.shiftKey && Boolean(S.checkpoint));
    const n = parseInt(e.key, 10);
    const levels = getLevels();
    if (e.code === 'BracketRight') { loadLevel((S.levelIdx + 1) % levels.length); return; }
    if (e.code === 'BracketLeft') { loadLevel((S.levelIdx - 1 + levels.length) % levels.length); return; }
    if (!S.keys.has('KeyL') && !S.keys.has('KeyT')) {
      if (S.levelPack === 'main') {
        if (S.playerMode !== 'two') {
          let msg = '';
          if (n === 1 && S.levelIdx >= 0) msg = toggleTemporalAnchor();
          else if (n === 2 && S.levelIdx >= 1) msg = stepSpatialDesync();
          else if (n === 3 && S.levelIdx >= 2) msg = toggleUnderclock();
          else if (n === 4 && S.levelIdx >= 3) msg = toggleInvincible();
          if (msg) banner(msg, 900);
        }
      } else if (n >= 1 && n <= levels.length) {
        loadLevel(n - 1);
      }
    }
  });
  addEventListener('keyup', e => S.keys.delete(e.code));
  addEventListener('blur', () => S.keys.clear());

  canvas.addEventListener('mousedown', e => {
    audio();
    if (S.bossPopup) { emit('bossPopupDismiss'); return; }
    if (S.state !== 'play') return;
    if (locked()) {
      if (S.playerMode !== 'two') S.wantSnap = true;
    } else if (e.button === 0) lock();
  });
  canvas.addEventListener('contextmenu', e => e.preventDefault());
  addEventListener('mousemove', e => {
    if (S.bossPopup) return;
    if (!locked() && !(e.buttons & 1)) return;
    S.yaw -= e.movementX * 0.0012;
    S.pitch = Math.max(-0.25, Math.min(1.2, S.pitch + e.movementY * 0.0012));
  });

  const startMode = (mode) => (e) => {
    e.stopPropagation();
    audio();
    if (mode === 'single') lock();
    hideOverlay();
    setPlayerMode(mode);
    loadLevel(0, 'main');
  };
  $('btnSingle')?.addEventListener('click', startMode('single'));
  $('btnTwo')?.addEventListener('click', startMode('two'));

  // end screen restarts in the current mode; menu requires picking Single or Two Player
  $('overlay').addEventListener('click', () => {
    if (S.state !== 'end') return;
    audio(); lock(); hideOverlay();
    loadLevel(0);
  });
}
